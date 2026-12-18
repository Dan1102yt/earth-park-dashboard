import {
  detectarPlan, notaCuadricula, fechaISO, parsearPestaña, parsearEncuestas,
  filtrarRespuestas, calcularNPS, resumirEncuestas, filasResumenCSV,
} from "../src/modulos/encuestas/calculo";

const ENCABEZADOS = [
  "Marca temporal", "Nombre", "Celular (WhatsApp)", "Fecha de tu visita",
  "Califica las experiencias [Tirolesa]", "Califica las experiencias [Caminata]",
  "Califica la operación [Comida]", "Califica la operación [Hospedaje]",
  "¿Qué tan satisfecho quedaste? (1 a 10)",
  "¿Qué tan probable es que recomiendes Earth Park a un amigo? (0 a 10)",
  "¿Recibiste lo que te prometimos?", "¿Te gustaría volver?",
  "¿Cómo supiste de Earth Park?", "¿Qué fue lo que más disfrutaste?", "¿Qué mejorarías?",
  "¿Nos autorizas a usar las imágenes de tu visita?", "¿Aceptas que te escribamos por WhatsApp?",
];

const PASADIA = {
  titulo: "Pasadía",
  values: [
    ENCABEZADOS,
    ["16/12/2026 10:00:00", "Ana", "3001112233", "14/12/2026", "5", "4", "3", "", "9", "10", "Sí, todo", "Sí", "Instagram, Amigos", "La tirolesa", "", "Sí", "Sí"],
    ["17/12/2026 09:00:00", "Luis", "3109998877", "15/12/2026", "4 - Bueno", "3", "2", "", "6", "5", "En parte", "No", "TikTok", "", "La comida", "No", "No"],
    ["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""],
  ],
};

const TESOROS = {
  titulo: "Respuestas 3D2N",
  values: [
    ENCABEZADOS,
    ["2026-12-01 08:00:00", "Marta", "3205554444", "2026-11-28", "Excelente", "5", "No aplica", "Muy malo", "10", "8", "Sí, todo", "Definitivamente", "Instagram", "Todo", "Más sombra", "Sí", "Sí"],
  ],
};

describe("Encuestas: lectura", () => {
  it("detecta el plan por el título de la pestaña o del formulario", () => {
    expect(detectarPlan("Pasadía").id).toBe("pasadia");
    expect(detectarPlan("Respuestas 2D1N").id).toBe("2D1N");
    expect(detectarPlan("Hoja 1", "Encuesta · Conoce y descansa en Macanal").id).toBe("2D1N");
    expect(detectarPlan("Tesoros del Valle de Tenza").id).toBe("3D2N");
    expect(detectarPlan("Hoja 1")).toBeNull();
  });

  it("lee notas de cuadrícula y deja en blanco lo no respondido", () => {
    expect(notaCuadricula("5")).toBe(5);
    expect(notaCuadricula("4 - Bueno")).toBe(4);
    expect(notaCuadricula("Muy malo")).toBe(1);
    expect(notaCuadricula("Excelente")).toBe(5);
    expect(notaCuadricula("")).toBeNull();
    expect(notaCuadricula("No aplica")).toBeNull();
  });

  it("entiende fechas en formato colombiano e ISO", () => {
    expect(fechaISO("14/12/2026")).toBe("2026-12-14");
    expect(fechaISO("2/1/2026 10:00:00")).toBe("2026-01-02");
    expect(fechaISO("2026-11-28")).toBe("2026-11-28");
    expect(fechaISO("")).toBeNull();
  });

  it("convierte una pestaña en respuestas e ignora filas vacías", () => {
    const rs = parsearPestaña(PASADIA);
    expect(rs).toHaveLength(2);
    const [ana] = rs;
    expect(ana).toMatchObject({ plan: "pasadia", fecha: "2026-12-14", nombre: "Ana", celular: "3001112233", nps: 10, satisfaccion: 9, promesaCumplida: true, volveria: true, aceptaWhatsapp: true, autorizaImagenes: true });
    expect(ana.canales).toEqual(["Instagram", "Amigos"]);
    expect(ana.notas).toEqual([
      { categoria: "Califica las experiencias", item: "Tirolesa", tipo: "experiencias", nota: 5 },
      { categoria: "Califica las experiencias", item: "Caminata", tipo: "experiencias", nota: 4 },
      { categoria: "Califica la operación", item: "Comida", tipo: "operacion", nota: 3 },
      { categoria: "Califica la operación", item: "Hospedaje", tipo: "operacion", nota: null },
    ]);
    expect(rs[1]).toMatchObject({ promesaCumplida: false, volveria: false, aceptaWhatsapp: false });
  });
});

describe("Encuestas: indicadores", () => {
  it("calcula el NPS: % promotores − % detractores", () => {
    expect(calcularNPS([10, 9, 8, 5]).nps).toBe(25);
    expect(calcularNPS([0, 6, 10]).nps).toBe(-33);
    expect(calcularNPS([null]).nps).toBeNull();
  });

  it("resume todas las pestañas", () => {
    const todas = parsearEncuestas([PASADIA, TESOROS]);
    const r = resumirEncuestas(todas);
    expect(r.respuestas).toBe(3);
    expect(r.nps).toBe(0); // 1 promotor (10), 1 pasivo (8), 1 detractor (5)
    expect(r.satisfaccion).toBe(8.3);
    expect(r.promesa).toBe(66.7);
    expect(r.volveria).toBe(66.7);
    expect(r.whatsapp).toBe(66.7);
    expect(r.canales).toEqual([
      { canal: "Instagram", total: 2 },
      { canal: "Amigos", total: 1 },
      { canal: "TikTok", total: 1 },
    ]);
    expect(r.experiencias.map((x) => [x.item, x.promedio, x.aMejorar])).toEqual([
      ["Tirolesa", 4.7, false],
      ["Caminata", 4, false],
    ]);
    expect(r.operacion.map((x) => [x.item, x.promedio, x.aMejorar])).toEqual([
      ["Comida", 2.5, true],
      ["Hospedaje", 1, true],
    ]);
    expect(r.comentarios[0]).toMatchObject({ fecha: "2026-12-15", mejoraria: "La comida" });
    expect(r.aceptanWhatsapp.map((x) => x.nombre)).toEqual(["Ana", "Marta"]);
    expect(r.autorizanImagenes.map((x) => x.celular)).toEqual(["3001112233", "3205554444"]);
  });

  it("marca a mejorar solo las 3 más bajas con nota menor a 4", () => {
    const items = ["A", "B", "C", "D", "E"];
    const notas = ["3", "2", "1", "3", "5"];
    const pestaña = { titulo: "Pasadía", values: [items.map((i) => `Experiencias [${i}]`), notas] };
    const r = resumirEncuestas(parsearPestaña(pestaña));
    // Bajo 4: A(3), B(2), C(1), D(3). Las 3 más bajas: C, B y D (empate con A, se ordena por nombre)
    expect(r.experiencias.filter((x) => x.aMejorar).map((x) => x.item).sort()).toEqual(["B", "C", "D"]);
    expect(r.experiencias.find((x) => x.item === "E").aMejorar).toBe(false);
  });

  it("filtra por plan y por fecha de la visita", () => {
    const todas = parsearEncuestas([PASADIA, TESOROS]);
    expect(filtrarRespuestas(todas, { plan: "3D2N" })).toHaveLength(1);
    expect(filtrarRespuestas(todas, { desde: "2026-12-01" })).toHaveLength(2);
    expect(filtrarRespuestas(todas, { desde: "2026-12-15", hasta: "2026-12-15" }).map((r) => r.nombre)).toEqual(["Luis"]);
  });

  it("el CSV del resumen no trae nombres ni celulares", () => {
    const csv = JSON.stringify(filasResumenCSV(resumirEncuestas(parsearEncuestas([PASADIA, TESOROS]))));
    expect(csv).toContain("NPS");
    expect(csv).not.toContain("Ana");
    expect(csv).not.toContain("3001112233");
  });
});

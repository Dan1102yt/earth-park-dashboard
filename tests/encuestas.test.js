import {
  normalizar, detectarPlan, notaCuadricula, fechaISO, nombreCorto, esRespuestaVacia, etiquetaPregunta, aliadoDe, a5,
  parsearPestaña, parsearEncuestas, filtrarRespuestas, calcularNPS, resumirEncuestas, filasResumenCSV, tasaRespuesta,
} from "../src/modulos/encuestas/calculo";

// ── Plantilla del script (cuadrículas, NPS, canal…) ─────────────────────────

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

// ── Formulario hecho a mano para un grupo (encabezados reales) ──────────────

const ENCABEZADOS_GRUPO = [
  "Marca temporal", "Nombre", "Numero de celular", "Autorizo el uso de imagenes para campañas…?",
  "¿Cuál fue la atracción o experiencia que más disfrutaste? (elige una opción):",
  "Cuál es tu evaluación del guia…?", "Tu evaluación de la calidad de los alimentos?",
  "Què recomendaciones harias para mejorar la experiencia?", "Qué opinion tienes de la visita a Earth Park?",
  "Agradecemos sus comentarios para las personas que brindaron el servicio…",
  "En general como evaluas las experiencias externas a Earth Park?",
  "Como evaluas la experiencia de minería en la Cascada dela 70?",
  "Agradecemos comentarios de nuestro aliado Robinson…",
  "Como evaluas tu experiencia en el Mirador La Mano del Minero?",
  "Como evaluas en general sitio y el almuerzo que consumimos en Macantour?",
  "Como evaluas el paseo en lancha \"Entre montañas y cascadas\"?",
  "Que calificacion das en general, la visita al Mirador del Cielo?",
  "Como evaluas la visita a los murales y el alumbrado navideño del parque de Macanal?",
  "Cual es la calificacion del guia…?",
  "En general como evaluas la experiencia vivida durante todo el día?",
  "Que recomendaciones o sugerencias nos das?…",
  "Agradecemos sus comentarios que podamos publicar en redes sociales… \"Conoce el Hollywood Boyacense\"",
];

const GRUPO = {
  titulo: "Respuestas de formulario 1",
  values: [
    ENCABEZADOS_GRUPO,
    ["13/12/2026 18:45:10", "María Fernanda López Pérez", "3001234567", "Sí", "Lancha", "5", "4", "Ninguna", "Excelente plan", "Gracias a Camilo", "9", "5", "Robinson es un crack", "4", "8", "5", "10", "3", "10", "9", "Más sombra en el almuerzo", "¡Increíble día, volvería!"],
    ["13/12/2026 19:02:00", "Pedro Gómez", "3109876543", "No", "Minería", "4", "3", "Todo bien", "Muy bueno", "", "8", "4", "", "5", "6", "4", "9", "2", "9", "10", "Puntualidad en la salida", "Lo recomiendo"],
    ["14/12/2026 8:10:00", "Ana", "3200000000", "Sí", "Lancha", "5", "2", "Que el bus sea más cómodo", "", "", "10", "", "", "", "7", "5", "", "3", "8", "8", "ninguna", ""],
  ],
};

const BOMBEROS = {
  titulo: "Pasadía – Bomberos Tocancipá",
  values: [
    ["Marca temporal", "Nombre", "Tu evaluación de la calidad de los alimentos?", "¿Qué tan satisfecho quedaste?"],
    ["20/12/2026 17:00:00", "Carlos Ruiz", "5", "4"],
  ],
};

describe("Encuestas: lectura", () => {
  it("normaliza encabezados con errores de tildes y signos", () => {
    expect(normalizar("Què recomendaciones harias?")).toBe("que recomendaciones harias");
    expect(normalizar("¿Cuál es tu evaluación del guía…?")).toBe("cual es tu evaluacion del guia");
  });

  it("detecta el plan por la pestaña, el formulario o cualquier encabezado", () => {
    expect(detectarPlan("Pasadía").id).toBe("pasadia");
    expect(detectarPlan("Respuestas 2D1N").id).toBe("2D1N");
    expect(detectarPlan("Hoja 1", "Encuesta · Conoce y descansa en Macanal").id).toBe("2D1N");
    expect(detectarPlan("Tesoros del Valle de Tenza").id).toBe("3D2N");
    expect(detectarPlan("Pasadía – Bomberos Tocancipá").id).toBe("pasadia");
    expect(detectarPlan("Respuestas de formulario 1", "", ENCABEZADOS_GRUPO).id).toBe("pasadia");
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

  it("pasa notas de 1 a 10 a la escala de 1 a 5", () => {
    expect(a5(10, 10)).toBe(5);
    expect(a5(1, 10)).toBe(1);
    expect(a5(8, 10)).toBe(4.1);
    expect(a5(0, 10, 0)).toBe(1);
    expect(a5(4, 5)).toBe(4);
  });

  it("arma etiquetas, aliados, nombres cortos y descarta respuestas vacías", () => {
    expect(etiquetaPregunta("Que calificacion das en general, la visita al Mirador del Cielo?")).toBe("Visita al Mirador del Cielo");
    expect(etiquetaPregunta("Tu evaluación de la calidad de los alimentos?")).toBe("Calidad de los alimentos");
    expect(aliadoDe("Agradecemos comentarios de nuestro aliado Robinson…")).toBe("Robinson");
    expect(aliadoDe("Comentarios para nuestro aliado Café Museo Somondoco, gracias")).toBe("Café Museo Somondoco");
    expect(nombreCorto("María Fernanda López Pérez")).toBe("María L.");
    expect(nombreCorto("Pedro Gómez")).toBe("Pedro G.");
    expect(nombreCorto("Ana")).toBe("Ana");
    for (const t of ["Ninguna", "ninguna.", "Todo bien", "TODO EXCELENTE!!", "Nada", "No", "Ninguna recomendación, gracias"]) expect(esRespuestaVacia(t)).toBe(true);
    expect(esRespuestaVacia("Más sombra")).toBe(false);
  });

  it("convierte la plantilla en respuestas e ignora filas vacías", () => {
    const rs = parsearPestaña(PASADIA);
    expect(rs).toHaveLength(2);
    const [ana] = rs;
    expect(ana).toMatchObject({ grupo: "Pasadía", plan: "pasadia", fecha: "2026-12-14", nombre: "Ana", celular: "3001112233", nps: 10, satisfaccion: 9, promesaCumplida: true, volveria: true, aceptaWhatsapp: true, autorizaImagenes: true });
    expect(ana.canales).toEqual(["Instagram", "Amigos"]);
    expect(ana.notas.map((n) => [n.categoria, n.item, n.nota])).toEqual([
      ["experiencias", "Tirolesa", 5],
      ["experiencias", "Caminata", 4],
      ["comida", "Comida", 3],
      ["operacion", "Hospedaje", null],
    ]);
    expect(ana.textos).toEqual([{ tipo: "comentario", pregunta: "Lo que más disfrutó", aliado: null, texto: "La tirolesa" }]);
    expect(ana.preguntado).toEqual({ nps: true, canal: true, volver: true, promesa: true, whatsapp: true, satisfaccion: true });
    expect(rs[1]).toMatchObject({ promesaCumplida: false, volveria: false, aceptaWhatsapp: false });
  });

  it("lee el formulario de un grupo: preguntas sueltas, escalas de 5 y de 10, sin NPS", () => {
    const rs = parsearPestaña(GRUPO);
    expect(rs).toHaveLength(3);
    const [maria] = rs;
    expect(maria).toMatchObject({
      grupo: "Respuestas de formulario 1", plan: "pasadia", fecha: "2026-12-13",
      nombre: "María Fernanda López Pérez", celular: "3001234567", autorizaImagenes: true,
      favorita: "Lancha", satisfaccion: 9, nps: null, volveria: null, canales: [],
    });
    expect(maria.preguntado).toMatchObject({ nps: false, canal: false, volver: false, satisfaccion: true });
    expect(maria.resumenAliados).toEqual({ valor: 9, escala: 10, nota: 4.6 });
    const nota = (item) => maria.notas.find((n) => n.item === item);
    expect(nota("Guia")).toMatchObject({ categoria: "equipo", valor: 5, escala: 5, nota: 5 });
    expect(nota("Cual es la calificacion del guia")).toMatchObject({ categoria: "equipo", valor: 10, escala: 10, nota: 5 });
    expect(nota("Calidad de los alimentos")).toMatchObject({ categoria: "comida", escala: 5 });
    expect(nota("Sitio y el almuerzo que consumimos en Macantour")).toMatchObject({ categoria: "comida", valor: 8, escala: 10, nota: 4.1 });
    expect(nota("Experiencia de minería en la Cascada dela 70")).toMatchObject({ categoria: "aliados", escala: 5 });
    expect(nota("Visita al Mirador del Cielo")).toMatchObject({ categoria: "aliados", escala: 10 });
    expect(maria.notas.filter((n) => n.categoria === "aliados")).toHaveLength(5);
    expect(maria.textos.map((t) => t.tipo).sort()).toEqual(["aliado", "comentario", "comentario", "mejorar", "testimonio"]);
    expect(maria.textos.find((t) => t.tipo === "aliado")).toMatchObject({ aliado: "Robinson", texto: "Robinson es un crack" });
  });

  it("usa la fecha de la marca temporal y el plan de la pestaña del grupo", () => {
    const [carlos] = parsearPestaña(BOMBEROS);
    expect(carlos).toMatchObject({ grupo: "Pasadía – Bomberos Tocancipá", plan: "pasadia", fecha: "2026-12-20", satisfaccion: 8 });
  });
});

describe("Encuestas: indicadores", () => {
  it("calcula el NPS: % promotores − % detractores", () => {
    expect(calcularNPS([10, 9, 8, 5]).nps).toBe(25);
    expect(calcularNPS([0, 6, 10]).nps).toBe(-33);
    expect(calcularNPS([null]).nps).toBeNull();
  });

  it("resume las pestañas de la plantilla", () => {
    const r = resumirEncuestas(parsearEncuestas([PASADIA, TESOROS]));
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
    const cat = (id) => r.categorias.find((c) => c.id === id).items.map((x) => [x.item, x.promedio, x.aMejorar]);
    expect(cat("experiencias")).toEqual([["Tirolesa", 4.7, false], ["Caminata", 4, false]]);
    expect(cat("comida")).toEqual([["Comida", 2.5, true]]);
    expect(cat("operacion")).toEqual([["Hospedaje", 1, true]]);
    expect(r.mejorar.map((x) => x.texto)).toEqual(["La comida", "Más sombra"]);
    expect(r.comentarios.map((x) => x.texto)).toEqual(["La tirolesa", "Todo"]);
    expect(r.aceptanWhatsapp.map((x) => x.nombre)).toEqual(["Ana", "Marta"]);
    expect(r.autorizanImagenes.map((x) => x.celular)).toEqual(["3001112233", "3205554444"]);
  });

  it("resume el formulario de un grupo", () => {
    const r = resumirEncuestas(parsearPestaña(GRUPO), { "Respuestas de formulario 1": 4 });
    expect(r.preguntado).toMatchObject({ nps: false, canal: false, volver: false, satisfaccion: true });
    expect(r.nps).toBeNull();
    expect(r.satisfaccion).toBe(9);
    expect(r.tasa.total).toEqual({ respuestas: 3, personas: 4, tasa: 75 });
    expect(r.resumenAliados).toEqual({ promedio: 4.6, escala: 10, promedioOriginal: 9, respuestas: 3 });

    const cat = (id) => r.categorias.find((c) => c.id === id).items;
    expect(cat("equipo").map((x) => [x.item, x.promedio, x.promedioOriginal])).toEqual([
      ["Guia", 4.7, 4.7],
      ["Cual es la calificacion del guia", 4.6, 9],
    ]);
    expect(cat("comida").map((x) => [x.item, x.promedio, x.aMejorar])).toEqual([
      ["Sitio y el almuerzo que consumimos en Macantour", 3.7, true],
      ["Calidad de los alimentos", 3, true],
    ]);
    const aliados = cat("aliados");
    expect(aliados).toHaveLength(5);
    expect(aliados[0]).toMatchObject({ item: "Visita al Mirador del Cielo", promedio: 4.8, promedioOriginal: 9.5, escala: 10 });
    expect(aliados.filter((x) => x.aMejorar).map((x) => x.item)).toEqual(["Visita a los murales y el alumbrado navideño del parque de Macanal"]);

    expect(r.favoritas).toEqual([{ estacion: "Lancha", total: 2 }, { estacion: "Minería", total: 1 }]);
    expect(r.mejorar.map((x) => x.texto)).toEqual(["Que el bus sea más cómodo", "Más sombra en el almuerzo", "Puntualidad en la salida"]);
    expect(r.testimonios).toEqual([
      expect.objectContaining({ texto: "¡Increíble día, volvería!", nombreCorto: "María L.", autorizaImagenes: true }),
      expect.objectContaining({ texto: "Lo recomiendo", nombreCorto: "Pedro G.", autorizaImagenes: false }),
    ]);
    expect(r.aliados).toEqual([{ aliado: "Robinson", comentarios: [expect.objectContaining({ texto: "Robinson es un crack" })] }]);
    expect(r.comentarios.map((x) => x.texto).sort()).toEqual(["Excelente plan", "Gracias a Camilo", "Muy bueno"]);
  });

  it("marca a mejorar solo las 3 más bajas con nota menor a 4", () => {
    const items = ["A", "B", "C", "D", "E"];
    const notas = ["3", "2", "1", "3", "5"];
    const pestaña = { titulo: "Pasadía", values: [items.map((i) => `Experiencias [${i}]`), notas] };
    const r = resumirEncuestas(parsearPestaña(pestaña));
    const exp = r.categorias.find((c) => c.id === "experiencias").items;
    // Bajo 4: A(3), B(2), C(1), D(3). Las 3 más bajas: C, B y D (empate con A, se ordena por nombre)
    expect(exp.filter((x) => x.aMejorar).map((x) => x.item).sort()).toEqual(["B", "C", "D"]);
    expect(exp.find((x) => x.item === "E").aMejorar).toBe(false);
  });

  it("filtra por plan, grupo y fecha de la visita", () => {
    const todas = parsearEncuestas([PASADIA, TESOROS, GRUPO, BOMBEROS]);
    expect(filtrarRespuestas(todas, { plan: "3D2N" })).toHaveLength(1);
    expect(filtrarRespuestas(todas, { plan: "pasadia" })).toHaveLength(6);
    expect(filtrarRespuestas(todas, { grupo: "Pasadía – Bomberos Tocancipá" }).map((r) => r.nombre)).toEqual(["Carlos Ruiz"]);
    expect(filtrarRespuestas(todas, { desde: "2026-12-15", hasta: "2026-12-15" }).map((r) => r.nombre)).toEqual(["Luis"]);
  });

  it("calcula la tasa de respuesta solo con los grupos que tienen personas", () => {
    const t = tasaRespuesta(parsearEncuestas([GRUPO, BOMBEROS]), { "Pasadía – Bomberos Tocancipá": 10 });
    expect(t.grupos.map((g) => [g.grupo, g.respuestas, g.personas, g.tasa])).toEqual([
      ["Pasadía – Bomberos Tocancipá", 1, 10, 10],
      ["Respuestas de formulario 1", 3, null, null],
    ]);
    expect(t.total).toEqual({ respuestas: 1, personas: 10, tasa: 10 });
  });

  it("el CSV del resumen no trae nombres, celulares ni textos, y marca lo que no se preguntó", () => {
    const filas = filasResumenCSV(resumirEncuestas(parsearEncuestas([PASADIA, TESOROS, GRUPO])));
    const csv = JSON.stringify(filas);
    expect(csv).toContain("NPS");
    for (const privado of ["Ana", "María", "3001112233", "3001234567", "Robinson es un crack", "Increíble"]) expect(csv).not.toContain(privado);
    const soloGrupo = filasResumenCSV(resumirEncuestas(parsearPestaña(GRUPO)));
    expect(soloGrupo.find((f) => f.indicador === "NPS").valor).toBe("No se preguntó");
  });
});

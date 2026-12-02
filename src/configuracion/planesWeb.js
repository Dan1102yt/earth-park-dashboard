// Planes tal como se venden en la página web (earthpark.com.co → Planes turísticos).
// Los usan los agentes de IA de marketing. Si cambian en la web, se cambian aquí.
// (Los precios de las reservas internas siguen en planesConfig.js.)

export const PLANES_WEB = [
  {
    id: "hollywood-boyacense",
    nombre: "Conoce el Hollywood Boyacense",
    duracion: "1 día (pasadía)",
    precio: 233000,
    etiqueta: "Ideal para empezar",
    incluye: "1 desayuno, 1 almuerzo, 1 refrigerio y degustación de postres; paseo en lancha entre montañas y cascadas por el embalse La Esmeralda; Mirador del Cielo; Mirador La Mano del Minero; experiencia de minería a cielo abierto; Experiencia Earth Park; seguro médico",
    noIncluye: "transporte ni guía",
  },
  {
    id: "conoce-y-descansa-en-macanal",
    nombre: "Conoce y descansa en Macanal",
    duracion: "2 días, 1 noche",
    precio: 543000,
    etiqueta: "Más popular",
    incluye: "2 desayunos, 2 almuerzos, 2 refrigerios, 1 cena y degustación de postres; alojamiento en Earth Park; paseo en lancha entre montañas y cascadas; Cascada de la 70; experiencia de minería a cielo abierto; Mirador La Mano del Minero y Mirador del Cielo; senderismo a casa campesina; Experiencia Earth Park; seguro médico",
    noIncluye: "transporte ni guía",
  },
  {
    id: "tesoros-del-valle-de-tenza",
    nombre: "Tesoros del Valle de Tenza",
    duracion: "3 días, 2 noches",
    precio: 954000,
    etiqueta: "Más completo",
    incluye: "3 desayunos, 3 almuerzos, 2 cenas, 2 refrigerios, masato de frutas y amasijo de sagú, helado sutatenzano y degustación de postres; taller de chicharrones de cuajada y molienda de caña; taller de cestería; 2 noches de alojamiento en Earth Park; paseo en lancha; Cascada de la 70, minería a cielo abierto y Mirador La Mano del Minero; Mirador del Cielo; senderismo a casa campesina; recorrido por el parque de Guateque con degustación de café; ingreso al Museo de la Radio; Experiencia Earth Park; guía acompañante; seguro médico",
    noIncluye: "transporte",
  },
];

// Otras opciones de la web (no son planes turísticos completos)
export const OTRAS_OPCIONES_WEB = [
  { nombre: "Vive Earth Park", precio: 60000, detalle: "entrada al parque con experiencia sensorial guiada, refrigerio, seguro y souvenir; no incluye transporte" },
  { nombre: "Plan para Empresas e Instituciones Educativas", precio: null, detalle: "se cotiza a la medida" },
];

export const NOTA_PRECIOS = "Valores por persona. Los niños menores de 5 años no pagan. Reservas por WhatsApp al 322 869 7438.";

const pesos = (n) => "$" + Number(n).toLocaleString("es-CO").replace(/,/g, ".");

export function textoPlanesWeb() {
  const planes = PLANES_WEB.map((p) => `- ${p.nombre} · ${p.duracion} · ${pesos(p.precio)} por persona (${p.etiqueta}). Incluye: ${p.incluye}. No incluye: ${p.noIncluye}.`);
  const otras = OTRAS_OPCIONES_WEB.map((o) => `- ${o.nombre}: ${o.precio ? `${pesos(o.precio)} por persona, ` : ""}${o.detalle}.`);
  return [...planes, "Otras opciones (menciónalas solo si el pedido las pide):", ...otras, NOTA_PRECIOS].join("\n");
}

// Subir una cotización en PDF: la IA la lee y se llena una cotización del panel para revisarla antes de guardar.
// El PDF original se guarda y es el que se comparte por WhatsApp.
import { llamarClaudeStream, extraerObjetoJSON } from "../marketing/agente/agenteApi";
import { itemDeCatalogo, CODIGO_GUIA, CODIGO_PLAN_PDF, PLAN_NOCHE } from "./calculo";
import { celebracionNueva, FOTO_CELEBRACION, FOTOS_RECORRIDOS } from "./propuesta";

export const MAX_MB_PDF = 15;

const texto = { type: "string" };
const entero = { type: "integer" };
const textos = { type: "array", items: texto };
const objeto = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const lista = (properties) => ({ type: "array", items: objeto(properties) });

const ESQUEMA = objeto({
  es_cotizacion: { type: "boolean" },
  numero: texto,
  cliente: texto, telefono: texto, origen: texto,
  titulo: texto, subtitulo: texto, mensaje: texto,
  llegada: texto, dias: entero, noches: entero,
  adultos: entero, ninos5: entero, menores5: entero,
  plan_id: texto,
  actividades: lista({ dia: entero, nombre: texto, codigo: texto }),
  celebracion: lista({ dia: entero, nombre: texto, titulo: texto, lineas: textos, precio: entero }),
  recorridos_dia: entero,
  recorridos: lista({ titulo: texto, duracion: texto, texto }),
  recorridos_nota: texto,
  incluye: texto, no_incluye: texto,
  guia_incluido: { type: "boolean" }, seguro_incluido: { type: "boolean" },
  total: entero, por_persona: entero, anticipo: entero,
  plazo: texto, politica: texto,
});

export function instrucciones(planes, catalogo) {
  return `El PDF es una cotización de Earth Park (ecoturismo en Macanal, Boyacá). Pasa sus datos al formato pedido.

Reglas:
- Copia los textos tal como están en el PDF. No inventes nada: si un dato no aparece, usa "" en los textos, 0 en los números y [] en las listas.
- Si el PDF no es una cotización, pon es_cotizacion en false.
- "llegada": AAAA-MM-DD. "plazo" (fecha límite para confirmar): AAAA-MM-DDTHH:MM en hora de 24 horas.
- Valores en pesos, enteros y sin puntos: $2.450.000 es 2450000. "total" es el valor final de todo el grupo.
- Personas: "ninos5" son niños de 5 años o más y "menores5" son menores de 5. Si solo dice "5 personas", van todas en adultos.
- "cliente": el nombre como sale en "Para". "subtitulo" es la línea pequeña que va encima del título de la portada.
- "actividades": una por cada punto del itinerario, con su día. En "codigo" pon el del catálogo que corresponda a la misma actividad; si ninguno corresponde con claridad, "".
- Lo que esté en una tarjeta aparte de celebración (cumpleaños, aniversario) va en "celebracion", no en "actividades". "nombre" es como sale en el valor; "precio" es su valor aparte, o 0 si no lo tiene.
- "recorridos": las opciones entre las que el cliente elige, y "recorridos_dia" el día al que pertenecen.
- "politica": solo la regla de cambio o cancelación de fechas.
- "plan_id": el que corresponda por duración.

Planes: ${JSON.stringify(planes.map((p) => ({ id: p.id, nombre: p.nombre, dias: p.dias, noches: p.noches })))}
Catálogo: ${JSON.stringify(catalogo.filter((c) => c.codigo !== CODIGO_GUIA).map((c) => ({ codigo: c.codigo, actividad: c.actividad })))}`;
}

const aBase64 = (archivo) => new Promise((res, rej) => {
  const lector = new FileReader();
  lector.onload = () => res(String(lector.result).split(",")[1]);
  lector.onerror = () => rej(new Error("No se pudo abrir el archivo."));
  lector.readAsDataURL(archivo);
});

export function revisarArchivo(archivo) {
  if (!archivo) return "Elige un archivo.";
  if (archivo.type !== "application/pdf" && !/\.pdf$/i.test(archivo.name || "")) return "El archivo debe ser un PDF.";
  if (archivo.size > MAX_MB_PDF * 1024 * 1024) return `El PDF pesa más de ${MAX_MB_PDF} MB. Expórtalo más liviano e intenta de nuevo.`;
  return "";
}

/** Lee el PDF con la IA del panel y devuelve sus datos (aún sin revisar). */
export async function leerPdf(archivo, planes, catalogo) {
  const r = await llamarClaudeStream(undefined, {
    max_tokens: 16000,
    output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA } },
    messages: [{
      role: "user",
      content: [
        { type: "document", source: { type: "base64", media_type: "application/pdf", data: await aBase64(archivo) } },
        { type: "text", text: instrucciones(planes, catalogo) },
      ],
    }],
  });
  const datos = r.stop_reason === "end_turn" ? extraerObjetoJSON(r.content.filter((b) => b.type === "text").map((b) => b.text).join("")) : null;
  if (!datos) throw new Error("La IA no alcanzó a leer el PDF completo. Intenta de nuevo.");
  if (!datos.es_cotizacion) throw new Error("Ese PDF no parece una cotización.");
  return datos;
}

const n = (v) => Math.max(0, Math.round(Number(v) || 0));
const s = (v) => String(v ?? "").trim();
const fecha = (v, re) => (re.test(s(v)) && !Number.isNaN(Date.parse(s(v))) ? s(v) : "");

/**
 * Arma la cotización del panel con lo leído. El total es siempre el del PDF: va en una sola línea, y las actividades
 * que están en el catálogo entran con precio 0 y su costo, para que el margen salga sin cambiar el valor.
 * @returns {{ cot, avisos: string[] }}
 */
export function cotizacionDesdePdf(d, { planes, catalogo, pdfUrl = "", usuario = null, existentes = [] }) {
  const avisos = [];
  const dias = Math.min(15, Math.max(1, n(d.dias)));
  const noches = n(d.noches);
  const plan = planes.find((p) => p.id === d.plan_id)
    || planes.find((p) => p.id !== PLAN_NOCHE && (p.dias || 1) === dias && n(p.noches) === noches)
    || planes[0];
  if (plan && plan.id !== PLAN_NOCHE && ((plan.dias || 1) !== dias || n(plan.noches) !== noches)) avisos.push(`El PDF es de ${dias} días y ${noches} noches, y quedó con el plan "${plan.nombre}". Revisa el plan.`);

  const porCodigo = Object.fromEntries(catalogo.map((c) => [c.codigo, c]));
  const diaValido = (x) => Math.min(dias, Math.max(1, n(x)));
  const sinCosto = [];
  const items = (d.actividades || []).filter((a) => s(a.nombre)).map((a) => {
    const c = a.codigo !== CODIGO_GUIA ? porCodigo[a.codigo] : null;
    if (!c) {
      const sinGasto = /^(llegada|regreso|salida|check)/i.test(s(a.nombre)) && !/desayuno|almuerzo|cena|refrigerio/i.test(a.nombre);
      if (!sinGasto) sinCosto.push(s(a.nombre));
      return { dia: diaValido(a.dia), codigo: "OTRA", actividad: s(a.nombre), unidad: "persona", precio: 0, costo: sinGasto ? 0 : null };
    }
    // persona_dia no sale en la lista del día: se muestra como actividad normal para no perder el texto del PDF
    return { ...itemDeCatalogo(c, diaValido(a.dia)), actividad: s(a.nombre), precio: 0, ...(c.unidad === "persona_dia" ? { unidad: "persona" } : {}) };
  });

  const celebraciones = (d.celebracion || []).filter((c) => s(c.nombre) || s(c.titulo)).map((c) => ({
    ...celebracionNueva(diaValido(c.dia)),
    actividad: s(c.nombre) || s(c.titulo),
    precio: n(c.precio),
    especial: { titulo: s(c.titulo) || s(c.nombre), lineas: (c.lineas || []).map(s).filter(Boolean) },
  }));
  const total = n(d.total);
  const aparte = celebraciones.reduce((x, c) => x + c.precio, 0);
  if (aparte > total) { celebraciones.forEach((c) => { c.precio = 0; }); avisos.push("El valor de la celebración era mayor que el total: quedó en $0, revísalo."); }
  const valorPlan = total - (aparte > total ? 0 : aparte);

  const internos = [{ dia: 1, codigo: CODIGO_PLAN_PDF, actividad: "Valor del plan (según el PDF)", unidad: "grupo_dia", precio: valorPlan, costo: 0, oculto: true }];
  const seguro = catalogo.find((c) => c.unidad === "persona_dia");
  const guia = porCodigo[CODIGO_GUIA];
  for (let dia = 1; dia <= dias; dia++) {
    if (d.seguro_incluido && seguro && !(d.actividades || []).some((a) => a.codigo === seguro.codigo)) internos.push({ ...itemDeCatalogo(seguro, dia), precio: 0, oculto: true });
    if (d.guia_incluido && guia) internos.push({ ...itemDeCatalogo(guia, dia), precio: 0, costo: guia.costo ?? guia.precio, oculto: true });
  }

  const adultos = n(d.adultos);
  const ninos5 = n(d.ninos5);
  const pagan = adultos + ninos5;
  const llegada = fecha(d.llegada, /^\d{4}-\d{2}-\d{2}$/);
  const numero = s(d.numero).replace(/[^\d]/g, "");

  if (!total) avisos.push("No encontré el valor total en el PDF.");
  if (!llegada) avisos.push("No encontré la fecha de llegada.");
  if (!pagan) avisos.push("No encontré cuántas personas vienen.");
  if (pagan && n(d.por_persona) && Math.abs(total / pagan - n(d.por_persona)) > 1000) avisos.push("El valor por persona del PDF no coincide con el total dividido entre las personas. Revisa cuántas pagan.");
  if (total && n(d.anticipo) && Math.abs(total / 2 - n(d.anticipo)) > 1000) avisos.push("El anticipo del PDF no es el 50 % del total.");
  if (!s(d.telefono)) avisos.push("El PDF no trae el WhatsApp del cliente.");
  if (sinCosto.length) avisos.push(`Sin costo en el catálogo (el margen real es menor): ${sinCosto.join(", ")}.`);
  avisos.push("Las fotos no se copian del PDF: salen las del plan. Solo importan si vas a usar el PDF del panel.");
  const repetida = numero && existentes.find((c) => c.cliente?.propuesta?.numero_pdf === numero || c.numero === Number(numero));
  if (repetida) avisos.push(`La N° ${numero} ya está en el panel: es la cotización N° ${repetida.numero}${repetida.cliente?.nombre ? ` (${repetida.cliente.nombre})` : ""}.`);

  const recorridos = (d.recorridos || []).filter((r) => s(r.titulo)).slice(0, 3).map((r) => ({ titulo: s(r.titulo), duracion: s(r.duracion), texto: s(r.texto) }));
  return {
    avisos,
    cot: {
      estado: "borrador",
      cliente: {
        nombre: s(d.cliente), telefono: s(d.telefono), origen: s(d.origen),
        propuesta: {
          titulo: s(d.titulo), subtitulo: s(d.subtitulo), incluye: s(d.incluye), no_incluye: s(d.no_incluye), politica: s(d.politica),
          plazo: fecha(d.plazo, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
          ...(recorridos.length ? { opciones: { dia: diaValido(d.recorridos_dia || dias), nota: s(d.recorridos_nota), lista: recorridos } } : {}),
          numero_pdf: numero, pdf_original: pdfUrl,
        },
      },
      adultos, ninos5, menores5: n(d.menores5),
      plan_id: plan?.id || null,
      ...(plan?.id === PLAN_NOCHE ? { noches: Math.max(1, noches) } : {}),
      llegada, tipo_cliente: "directo", descuento: 0,
      incluir_guia: false, // el guía ya está dentro del total del PDF
      dias_guia: dias,
      items: [...items, ...celebraciones, ...internos],
      fotos: {
        ...structuredClone(plan?.fotos || {}),
        ...(celebraciones.length ? { especial: FOTO_CELEBRACION } : {}),
        ...(recorridos.length ? { opciones: [...FOTOS_RECORRIDOS] } : {}),
      },
      mensaje: s(d.mensaje) || plan?.mensaje || "",
      origen: "panel",
      pdf_url: pdfUrl || null,
      creado_por: usuario?.nombre || usuario?.username || null,
    },
  };
}

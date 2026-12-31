// Convierte un guion pegado (tabla, texto suelto, Word…) en escenas que el panel entiende.
// La IA NO reescribe: copia la locución y el texto en pantalla tal cual.
// Además, Mateo arma la lista de tomas para salir a grabar (reglas en cerebro/estructura-video.md, parte "Grabación").

import ESTRUCTURA_VIDEO from "@cerebro/estructura-video.md?raw"; // se edita en cerebro/

// Formato de la lista de tomas (se guarda en contenido_plan.propuesta.tomas)
export const REGLAS_TOMAS = `LISTA DE TOMAS ("tomas"), para grabar todo en una sola salida:
- Siempre vertical 9:16.
- Por cada escena, la toma principal y además 2 o 3 tomas extra de cada lugar (otro plano, otro ángulo o un detalle), para tener de dónde elegir.
- "plano": solo "general", "medio", "detalle" o "pov".
- "lugar": el sitio de Earth Park o de Macanal donde se graba (escríbelo igual en todas las tomas de ese sitio).
- "accion": qué pasa en cuadro, en una frase.
- "segundos": cuánto grabar (deja margen: cada escena del video final dura de 1,5 a 3 s).
- "hora_luz": la mejor hora o luz para ese lugar (ej. "6:00 a. m., luz dorada", "mediodía, sombra").
- "nota": recordatorio útil (lente, movimiento, quién sale, qué evitar).
- La primera toma (escena 1) debe entenderse sin sonido.
Formato: "tomas":[{"escena":1,"plano":"general|medio|detalle|pov","lugar":"...","accion":"...","segundos":4,"hora_luz":"...","nota":"..."}]`;

/** Mateo arma la lista de tomas de una pieza del plan de la Oficina (tema, gancho y guion si lo hay). */
export function promptListaTomas({ tema, gancho = "", tipo = "reel", escenas = [] }) {
  const guion = escenas.length
    ? escenas.map((e, i) => `${i + 1}. ${e.toma || e.visual?.prompt || ""} | ${e.locucion || e.narracion || ""} | ${e.texto || ""}`).join("\n")
    : "(todavía no hay guion: propón las escenas siguiendo la estructura gancho → intro → desarrollo → cierre)";
  return `Eres Mateo, guionista de Earth Park (ecoturismo en Macanal, Boyacá). Vamos a grabar con celular un ${tipo} sobre: "${tema}".
${gancho ? `Gancho aprobado: "${gancho}".` : ""}

Escenas del guion (toma | locución | texto en pantalla):
${guion}

${REGLAS_TOMAS}

Responde SOLO con este JSON: {"tomas":[...]}`;
}

/** Mateo escribe el guion de una pieza ya aprobada en la Oficina, respetando lo planeado. */
export function promptGuionDelPlan({ tema, propuesta = {} }) {
  const { gancho, pilar, objetivo, por_que: porQue, tomas = [] } = propuesta || {};
  return `Eres Mateo, guionista de Earth Park (ecoturismo en Macanal, Boyacá). Oscar ya aprobó esta pieza del plan. Escribe el guion para hacerla con fotos y videos REALES del parque.

LO APROBADO (no lo cambies por otra idea):
- Tema: ${tema}
${[gancho && `- Gancho: "${gancho}"`, pilar && `- Pilar: ${pilar}`, objetivo && `- Objetivo: ${objetivo}`, porQue && `- Por qué se hace: ${porQue}`].filter(Boolean).join("\n")}
${tomas.length ? `\nTOMAS YA PLANEADAS (arma las escenas con estas, no propongas otras):\n${tomas.map((t) => `- ${t.lugar} (${t.plano}): ${t.accion}`).join("\n")}\n` : ""}
${ESTRUCTURA_VIDEO.trim()}

REGLAS:
- ${gancho ? "La locución de la escena 1 es el gancho aprobado, copiado palabra por palabra." : "La escena 1 es el gancho: máximo 10 palabras."}
- Entre 6 y 9 escenas, de 25 a 45 segundos en total. Locución de 8 a 20 palabras por escena, en español de Colombia con "tú" (sin voseo).
- "texto": texto en pantalla corto (máximo 6 palabras). "toma": qué foto o video real va en la escena.
- No inventes cifras, precios, testimonios ni datos.
- La última escena lleva "cierre": true. "cta" es el texto corto del botón final.

${tomas.length ? 'Deja "tomas" como [].' : REGLAS_TOMAS}

Responde SOLO con este JSON:
{"titulo":"nombre corto del video","cta":"...","musica_sugerida":"...","caption":"texto para publicar","hashtags":["#..."],"escenas":[{"desde":"00:00","hasta":"00:06","toma":"...","locucion":"...","texto":"...","cierre":false}],"tomas":[]}`;
}

export function promptOrdenarGuion(texto) {
  return `Te paso el guion de un video promocional de Earth Park (ecoturismo en Macanal, Boyacá). Puede venir como tabla copiada, con columnas pegadas o desordenado.

Tu trabajo es SOLO ordenarlo en escenas. No reescribas, no resumas, no inventes:
- "locucion": copia exactamente lo que dice el narrador en esa escena (sin comillas).
- "texto": copia exactamente el texto en pantalla de esa escena (con sus emojis).
- "toma": copia la descripción de la toma o imagen sugerida.
- "desde" / "hasta": los tiempos como "00:06". Si no vienen, repártelos según lo largo de cada locución (unas 2,6 palabras por segundo, mínimo 4 s).
- La última escena (logo, contacto, llamada a la acción) lleva "cierre": true.
- "cta": la llamada a la acción corta para el botón final (ej. "Reserva tu cupo"). Si no hay, usa "Reserva tu cupo".
- "musica_sugerida": lo que diga el guion sobre la música, o "".
- Si algo viene en voseo, pásalo a "tú" (español de Colombia).

${REGLAS_TOMAS}

Responde SOLO con este JSON:
{"titulo":"nombre corto del video","cta":"...","musica_sugerida":"...","escenas":[{"desde":"00:00","hasta":"00:06","toma":"...","locucion":"...","texto":"...","cierre":false}],"tomas":[...]}

GUION:
${texto}`;
}

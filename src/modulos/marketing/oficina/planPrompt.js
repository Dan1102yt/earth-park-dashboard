// El Estratega arma el plan semanal y ajusta propuestas según lo que digas en la reunión.
import { SISTEMA_AGENTE } from "../agente/agentePrompts";
import { extraerObjetoJSON, llamarClaudeStream } from "../agente/agenteApi";
import { MODELO_CLAUDE } from "../../../configuracion/modelosIA";
import { GUIA_GANCHOS } from "../agente/ganchos";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev";
const MODEL = MODELO_CLAUDE;

const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

async function preguntar(prompt, max = 4000) {
  let ultimo = null;
  // Hasta 3 intentos: si la respuesta se cortó por espacio, el siguiente intento da más margen; si vino mal escrita, se repite.
  for (let intento = 0; intento < 3; intento++) {
    const margen = ultimo?.stop_reason === "max_tokens" ? Math.min(16000, max * 2 ** intento * 1.5) : max;
    const data = await llamarClaudeStream(WORKER_URL, { model: MODEL, max_tokens: Math.round(margen), system: SISTEMA_AGENTE, messages: [{ role: "user", content: prompt }] });
    const texto = (data?.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    const obj = extraerObjetoJSON(texto);
    if (obj) return obj;
    ultimo = { stop_reason: data?.stop_reason, texto };
  }
  const motivo = ultimo.stop_reason === "max_tokens" ? "se cortó por falta de espacio" : "vino mal escrita";
  throw new Error(`El agente respondió algo que no se pudo leer (${motivo}). Empieza así: «${(ultimo.texto || "").trim().slice(0, 120)}»`);
}

const FORMATOS = `- "reel": video explicativo/documental (se produce en Videos cine IA). Curiosidades de naturaleza, ciencia del
  bienestar, el Valle de Tenza, la mariposa 88, la restauración de la tierra.
- "carrusel": 6–8 slides guardables (se produce en Carruseles). Guías, listas, errores comunes, qué empacar, planes.`;

const sumar = (ymd, n) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const hoyYmd = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
// Mejores horarios para Bogotá, en orden de preferencia (0 = lunes)
const PREFERENCIA = [[1, "18:30"], [3, "18:30"], [6, "10:00"], [5, "10:00"], [2, "18:30"], [4, "18:30"], [0, "18:30"]];

/** Días que se pueden usar en esa semana (si es la semana actual, solo de hoy en adelante). */
export function diasDeSemana(semana, hoy = hoyYmd()) {
  return DIAS.map((nombre, i) => ({ nombre, fecha: sumar(semana, i), i })).filter((d) => d.fecha >= hoy);
}

/**
 * Deja el plan dentro de la semana pedida: máximo `cantidad` publicaciones, cada una en un día de esa semana
 * y sin repetir día mientras haya días libres. Si la IA puso una fecha por fuera, se mueve al mejor día libre.
 */
export function ajustarALaSemana(propuestas, semana, cantidad, hoy = hoyYmd()) {
  const dias = diasDeSemana(semana, hoy);
  if (!dias.length) return [];
  const validas = new Set(dias.map((d) => d.fecha));
  const usados = new Set();
  const libres = () => PREFERENCIA.map(([i, h]) => ({ fecha: sumar(semana, i), hora: h })).filter((x) => validas.has(x.fecha) && !usados.has(x.fecha));
  const salida = [];
  for (const p of propuestas.slice(0, cantidad)) {
    let { dia, hora } = p;
    if (!validas.has(dia) || usados.has(dia)) {
      const l = libres()[0] || { fecha: dias[salida.length % dias.length].fecha, hora: "18:30" };
      dia = l.fecha; hora = validas.has(p.dia) ? hora : l.hora;
    }
    usados.add(dia);
    salida.push({ ...p, dia, hora: /^\d{1,2}:\d{2}$/.test(hora || "") ? hora : "18:30" });
  }
  return salida.sort((a, b) => `${a.dia}${a.hora}`.localeCompare(`${b.dia}${b.hora}`));
}

/**
 * Plan de una semana.
 * semana: "YYYY-MM-DD" (lunes) · cantidad: publicaciones · previas: temas ya publicados o planeados (para no repetir)
 * indicaciones: lo que Oscar quiera para esa semana (opcional)
 */
export async function pedirPlanSemana({ semana, cantidad = 4, previas = [], indicaciones = "", investigacion = "" }) {
  const hoy = new Date().toLocaleDateString("es-CO", { timeZone: "America/Bogota", dateStyle: "full" });
  const dias = diasDeSemana(semana);
  const n = Math.max(1, Math.min(cantidad, dias.length));
  const prompt = `Hoy es ${hoy}. Arma el plan de Instagram de Earth Park SOLO para la semana del lunes ${semana} al domingo ${sumar(semana, 6)}.

FECHAS PERMITIDAS (usa únicamente estas en "dia", ninguna otra):
${dias.map((d) => `- ${d.nombre} ${d.fecha}`).join("\n")}

- EXACTAMENTE ${n} publicaciones (ni una más), mezcla de formatos:
${FORMATOS}
- Cada una con un objetivo claro (alcance, guardados, conversación o reservas) y un pilar de contenido distinto.
- Ten en cuenta la temporada (fechas especiales, festivos de Colombia, temporada alta de noviembre a enero).
- No repitas estos temas recientes: ${previas.length ? previas.slice(0, 30).join(" | ") : "(ninguno)"}.
- Días y horas buenas para una audiencia de Bogotá (ej. martes y jueves 6:30 p. m., domingo 10:00 a. m.); no dos el mismo día.
${indicaciones ? `- Indicaciones de Oscar para esta semana: ${indicaciones}` : ""}
${investigacion ? `
INFORME DE INVESTIGACIÓN DE ESTA SEMANA (úsalo para decidir temas, formatos y ganchos):
${investigacion}
` : ""}
${GUIA_GANCHOS}

Responde ÚNICAMENTE con JSON válido:
{"resumen":"2 o 3 frases como si se lo dijeras a Oscar en una reunión: el enfoque de la semana y por qué",
 "propuestas":[{"tipo":"reel|carrusel","tema":"el tema tal como se le pediría al productor","gancho":"primera frase o portada",
 "por_que":"por qué funciona (1 frase)","pilar":"educación|inspiración|comunidad|venta|detrás de cámaras",
 "objetivo":"alcance|guardados|conversación|reservas","dia":"YYYY-MM-DD","hora":"HH:MM"}]}
Usa comillas simples dentro de los textos; nunca comillas dobles dentro de los valores.`;
  if (!dias.length) throw new Error("Esa semana ya terminó. Pide el plan de la próxima.");
  const r = await preguntar(prompt, 6000);
  if (!Array.isArray(r.propuestas) || !r.propuestas.length) throw new Error("El plan llegó vacío. Intenta de nuevo.");
  r.propuestas = ajustarALaSemana(r.propuestas, semana, n);
  return r;
}

/** Ajusta una propuesta según el comentario de Oscar en la reunión. */
export async function ajustarPropuesta(fila, comentario) {
  const actual = { tipo: fila.tipo, tema: fila.tema, ...fila.propuesta, fecha: fila.fecha_publicacion };
  const prompt = `Estamos en la reunión de planeación de Instagram de Earth Park. Esta es una propuesta tuya:
${JSON.stringify(actual)}

Oscar te dice: "${comentario}"

Ajusta la propuesta según lo que pide (si pide otro tema, propón uno nuevo; si pide otro día u hora, cámbialo).
${fila.semana ? `El día debe quedar dentro de la semana del ${fila.semana} al ${sumar(fila.semana, 6)}.` : ""}
Responde ÚNICAMENTE con JSON válido:
{"respuesta":"lo que le contestas a Oscar, 1 o 2 frases, cercano","tipo":"reel|carrusel","tema":"...","gancho":"...","por_que":"...",
 "pilar":"...","objetivo":"...","dia":"YYYY-MM-DD","hora":"HH:MM"}`;
  return preguntar(prompt, 1500);
}

/** "YYYY-MM-DD" + "HH:MM" (hora de Colombia) → ISO. */
export function fechaColombia(dia, hora = "18:30") {
  if (!dia) return null;
  const h = /^\d{1,2}:\d{2}$/.test(hora || "") ? hora.padStart(5, "0") : "18:30";
  const d = new Date(`${dia}T${h}:00-05:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO → "martes 28 · 6:30 p. m." en hora de Colombia. */
export function fechaBonita(iso) {
  if (!iso) return "Sin fecha";
  const d = new Date(iso);
  const dia = d.toLocaleDateString("es-CO", { timeZone: "America/Bogota", weekday: "long", day: "numeric", month: "short" });
  const hora = d.toLocaleTimeString("es-CO", { timeZone: "America/Bogota", hour: "numeric", minute: "2-digit" });
  return `${dia} · ${hora}`;
}

/** ISO → valor para <input type="datetime-local"> en hora de Colombia. */
export function aInputLocal(iso) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() - 5 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}
export const desdeInputLocal = (v) => (v ? new Date(`${v}:00-05:00`).toISOString() : null);

export { DIAS };

// Postvisita: qué hacer después de cada visita, cuándo y con qué mensaje. Funciones puras (sin React ni Supabase).
// Todo se guarda en la reserva (datos.postvisita). La app nunca envía nada: arma el texto y abre WhatsApp.
// Las fechas se cuentan en hora de Colombia desde la fecha de salida (fecha_fin).
import { normalizar, detectarPlan } from "../encuestas/calculo";

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Fecha de hoy en Colombia (UTC−5, sin horario de verano) como "AAAA-MM-DD". */
export const hoyColombia = (ahora = new Date()) => new Date(ahora.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

const fechaUTC = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
export const diasEntre = (desde, hasta) => Math.round((fechaUTC(hasta) - fechaUTC(desde)) / 864e5);
export const sumarDias = (iso, n) => { const f = fechaUTC(iso); f.setUTCDate(f.getUTCDate() + n); return f.toISOString().slice(0, 10); };

/** "15 ene" */
export const diaMesCorto = (iso) => { const f = fechaUTC(iso); return `${f.getUTCDate()} ${MESES_CORTOS[f.getUTCMonth()]}`; };
/** "sábado 15 de enero" */
export const fechaLarga = (iso) => { const f = fechaUTC(iso); return `${DIAS[f.getUTCDay()]} ${f.getUTCDate()} de ${MESES[f.getUTCMonth()]}`; };

// ── Plan: nombre corto (pestaña) y nombre de la experiencia (mensaje) ──
const PLAN_CORTO = { visita: "Pasadía", pasadia: "Pasadía", "2D1N": "2D1N", "3D2N": "3D2N", vive_earth_park: "Vive Earth Park", noche_desayuno: "Noche con desayuno" };
const PLAN_LARGO = {
  visita: "el Pasadía Hollywood Boyacense", pasadia: "el Pasadía Hollywood Boyacense", "2D1N": "el plan Conoce y descansa en Macanal",
  "3D2N": "el plan Tesoros del Valle de Tenza", vive_earth_park: "Vive Earth Park", noche_desayuno: "una noche con desayuno en Earth Park",
};
export const planCorto = (plan) => PLAN_CORTO[plan] || String(plan || "Visita");
export const planLargo = (plan) => PLAN_LARGO[plan] || planCorto(plan);

export const tieneHospedaje = (r) => !!r?.fecha_fin && r.fecha_fin > r.fecha_inicio;

// ── Nombre de la pestaña de respuestas ──
// "<Plan> – <cliente> <día mes>", p. ej. "2D1N – Familia Pérez 15 ene". Sin los signos que Google no admite, único y de 100 caracteres como máximo.
export function nombrePestaña(reserva, existentes = []) {
  const limpiar = (s) => String(s || "").replace(/[\[\]*?/\\:'"]/g, " ").replace(/\s+/g, " ").trim();
  const fecha = diaMesCorto(reserva.fecha_inicio);
  const plan = planCorto(reserva.plan);
  const fijo = `${plan} – `.length + 1 + fecha.length;
  const cliente = limpiar(reserva.cliente || "Grupo").slice(0, Math.max(10, 100 - fijo - 5)).trim();
  const base = limpiar(`${plan} – ${cliente} ${fecha}`).slice(0, 100);
  const usados = new Set(existentes.map((x) => normalizar(x)));
  if (!usados.has(normalizar(base))) return base;
  for (let i = 2; ; i++) {
    const extra = ` (${i})`;
    const otro = base.slice(0, 100 - extra.length) + extra;
    if (!usados.has(normalizar(otro))) return otro;
  }
}

/** El parser de Encuestas debe reconocer el plan de la pestaña. */
export const planDePestaña = (nombre) => detectarPlan(nombre)?.id || null;

// ── Cronograma ──
// desde/hasta: días después de la salida. "Antes de 48 h": hasta el día +2.
export const ACCIONES = [
  { id: "encuesta", titulo: "Generar la encuesta", desde: 1, hasta: 1 },
  { id: "agradecimiento", titulo: "Enviar el agradecimiento", desde: 1, hasta: 1 },
  { id: "informe", titulo: "Informe interno", desde: 1, hasta: 3 },
  { id: "recordatorio", titulo: "Recordatorio de la encuesta", desde: 3, hasta: 3 },
  { id: "llamar", titulo: "Llamar a quien calificó 6 o menos", desde: 1, hasta: 2 },
  { id: "regreso", titulo: "Oferta de regreso", desde: 30, hasta: 60 },
];

const hecha = (pv = {}, id, contexto) => {
  if (id === "encuesta") return !!pv.encuesta?.url;
  if (id === "informe") return !!pv.informe?.hecho;
  if (id === "llamar") return contexto.bajas.length > 0 && contexto.bajas.every((b) => pv.llamados?.[b.clave]);
  return !!pv.enviados?.[id];
};

/**
 * Acciones de una reserva con su fecha y estado.
 * contexto: { respuestas: número de respuestas, bajas: [{ clave }] personas que calificaron 6 o menos }
 * estado: "hecha" · "hoy" (toca ahora) · "vencida" · "futura" · "no_aplica"
 */
export function accionesDe(reserva, hoy = hoyColombia(), contexto = {}) {
  const ctx = { respuestas: 0, bajas: [], ...contexto };
  const pv = reserva.postvisita || {};
  const personas = Number(reserva.total_personas) || 0;
  const transcurridos = diasEntre(reserva.fecha_fin || reserva.fecha_inicio, hoy);
  return ACCIONES.map((a) => {
    const base = { ...a, fecha: sumarDias(reserva.fecha_fin || reserva.fecha_inicio, a.desde), fechaLimite: sumarDias(reserva.fecha_fin || reserva.fecha_inicio, a.hasta) };
    let aplica = true;
    if (a.id === "recordatorio") aplica = !!pv.encuesta?.url && ctx.respuestas < personas;
    if (a.id === "llamar") aplica = ctx.bajas.length > 0;
    if (!aplica) return { ...base, estado: "no_aplica" };
    if (hecha(pv, a.id, ctx)) return { ...base, estado: "hecha", hechaEl: a.id === "informe" ? pv.informe?.fecha_hecho || null : a.id === "encuesta" ? pv.encuesta?.creada || null : pv.enviados?.[a.id] || null };
    if (transcurridos < a.desde) return { ...base, estado: "futura" };
    if (transcurridos > a.hasta) return { ...base, estado: "vencida" };
    return { ...base, estado: "hoy" };
  });
}

/**
 * Reservas para la lista de postvisita: terminadas en los últimos 60 días (contando desde fecha_fin, en hora de Colombia).
 * Primero las que tienen algo para hoy; luego las más recientes.
 */
export function pendientesPostvisita(reservas = [], hoy = hoyColombia()) {
  return reservas
    .filter((r) => !r.es_historico && (r.fecha_fin || r.fecha_inicio))
    .map((r) => {
      const dias = diasEntre(r.fecha_fin || r.fecha_inicio, hoy);
      const acciones = accionesDe(r, hoy);
      return { reserva: r, dias, acciones, paraHoy: acciones.filter((a) => a.estado === "hoy").length, vencidas: acciones.filter((a) => a.estado === "vencida").length };
    })
    .filter((x) => x.dias >= 0 && x.dias <= 60)
    .sort((a, b) => (b.paraHoy > 0) - (a.paraHoy > 0) || a.dias - b.dias);
}

// ── Teléfono ──
/** Teléfono guardado en la reserva, o el que quedó en las notas de las reservas antiguas ("Tel. 300…"). */
export function telefonoDe(reserva, cotizacion = null) {
  if (reserva?.cliente_telefono) return String(reserva.cliente_telefono);
  if (cotizacion?.cliente?.telefono) return String(cotizacion.cliente.telefono);
  const m = String(reserva?.notas || "").match(/Tel\.?\s*([+\d][\d\s-]{6,})/i);
  return m ? m[1].trim() : "";
}

/** Enlace wa.me con el texto (Colombia +57 si el número viene sin indicativo). */
export function enlaceWa(telefono, texto) {
  let d = String(telefono || "").replace(/\D/g, "");
  if (d.length === 10) d = `57${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto || "")}`;
}

// ── Mensajes ──
export const PLANTILLAS = {
  agradecimiento: "🌿 ¡Gratitud infinita desde el corazón del Valle de Tenza!\n\nQuerido(s) [grupo o familia]:\n\nDesde Earth Park – Parque de la Gratitud queremos agradecerles por elegirnos el pasado [día y fecha] para vivir [experiencia]. Un reconocimiento especial a [organizador], por [qué hizo]; a [líder], por [qué hizo]; y a cada una de las [n] personas que nos acompañaron.\n\n🌱 [Símbolo que quedó en el parque y cómo lo vamos a cuidar.]\n\n📸 1. Fotos y videos de la jornada: [enlace a Drive]\n📋 2. Encuesta de percepción y autorización de uso de imagen: [enlace a la encuesta]\n⭐ 3. Reseña en Google Maps: [enlace] · Instagram: [enlace] · TikTok: [enlace] · Facebook: [enlace]\n\nY si esta vivencia tocó su corazón, invítenos a sus familiares, amigos y colegas. Esta siempre será su casa y su refugio en la montaña.\n\nCon todo nuestro aprecio,\nFamilia Earth Park 🦋🌿",
  recordatorio: "¡Hola, [nombre]! Esperamos que sigan disfrutando los recuerdos de su visita 🌿 Si tienen 2 minutos, su opinión en esta encuesta nos ayuda muchísimo a mejorar: [enlace]. ¡Gracias!",
  regreso: "¡Hola, [nombre]! El Valle de Tenza te sigue esperando 🌿 Como ya nos visitaste, tienes [beneficio de regreso] en tu próxima reserva hasta el [fecha]. Y si nos recomiendas, tu referido recibe [beneficio] y tú [beneficio]. Solo deben decir tu nombre al reservar.",
};

const lleno = (v) => v != null && String(v).trim() !== "";
const poner = (texto, marca, valor) => (lleno(valor) ? texto.split(marca).join(String(valor).trim()) : texto);

/** Corchetes que quedan sin llenar (para avisar antes de copiar). */
export const faltantes = (texto) => [...new Set(String(texto || "").match(/\[[^\]]+\]/g) || [])];

/**
 * Agradecimiento. campos: { grupo, fecha, experiencia, organizador, organizador_hizo, lider, lider_hizo, personas, simbolo,
 * drive, encuesta, resena, instagram, tiktok, facebook }.
 * Opcionales (organizador, líder y símbolo): si están vacíos se quita la frase o la línea completa.
 */
export function mensajeAgradecimiento(c = {}) {
  let t = PLANTILLAS.agradecimiento;
  // Reconocimientos opcionales: se arman según lo que haya
  const reconoce = [];
  if (lleno(c.organizador)) reconoce.push(`a ${c.organizador.trim()}${lleno(c.organizador_hizo) ? `, por ${c.organizador_hizo.trim()}` : ""}`);
  if (lleno(c.lider)) reconoce.push(`a ${c.lider.trim()}${lleno(c.lider_hizo) ? `, por ${c.lider_hizo.trim()}` : ""}`);
  const cada = `a cada una de las ${lleno(c.personas) ? c.personas : "[n]"} personas que nos acompañaron`;
  const frase = reconoce.length
    ? `Un reconocimiento especial ${[...reconoce, `y ${cada}`].join("; ")}.`
    : `Un reconocimiento especial ${cada}.`;
  t = t.replace("Un reconocimiento especial a [organizador], por [qué hizo]; a [líder], por [qué hizo]; y a cada una de las [n] personas que nos acompañaron.", frase);
  // Símbolo: opcional, se quita la línea si no hay
  t = lleno(c.simbolo) ? t.replace("[Símbolo que quedó en el parque y cómo lo vamos a cuidar.]", c.simbolo.trim()) : t.replace("🌱 [Símbolo que quedó en el parque y cómo lo vamos a cuidar.]\n\n", "");
  t = poner(t, "[grupo o familia]", c.grupo);
  t = poner(t, "[día y fecha]", c.fecha);
  t = poner(t, "[experiencia]", c.experiencia);
  t = poner(t, "[enlace a Drive]", c.drive);
  t = poner(t, "[enlace a la encuesta]", c.encuesta);
  // Redes: cada enlace en su lugar; si una red no tiene enlace, se quita esa parte
  const redes = [["Reseña en Google Maps", c.resena], ["Instagram", c.instagram], ["TikTok", c.tiktok], ["Facebook", c.facebook]];
  const conEnlace = redes.filter(([, v]) => lleno(v)).map(([k, v]) => `${k}: ${v.trim()}`);
  t = t.replace("⭐ 3. Reseña en Google Maps: [enlace] · Instagram: [enlace] · TikTok: [enlace] · Facebook: [enlace]",
    conEnlace.length ? `⭐ 3. ${conEnlace.join(" · ")}` : "⭐ 3. Reseña en Google Maps: [enlace] · Instagram: [enlace] · TikTok: [enlace] · Facebook: [enlace]");
  return quitarLineasVacias(t);
}

export function mensajeRecordatorio(c = {}) {
  return quitarLineasVacias(poner(poner(PLANTILLAS.recordatorio, "[nombre]", c.nombre), "[enlace]", c.encuesta));
}

/** Regreso: los beneficios los escribe el usuario (no se inventan ni dependen de dejar una reseña). */
export function mensajeRegreso(c = {}) {
  let t = poner(PLANTILLAS.regreso, "[nombre]", c.nombre);
  t = poner(t, "[beneficio de regreso]", c.beneficio_regreso);
  t = poner(t, "[fecha]", c.fecha_limite);
  // Referidos: opcional; si no hay beneficios para referidos se quita esa frase
  if (!lleno(c.beneficio_referido) && !lleno(c.beneficio_tu)) t = t.replace(" Y si nos recomiendas, tu referido recibe [beneficio] y tú [beneficio]. Solo deben decir tu nombre al reservar.", "");
  else t = t.replace("tu referido recibe [beneficio]", `tu referido recibe ${lleno(c.beneficio_referido) ? c.beneficio_referido.trim() : "[beneficio]"}`).replace("y tú [beneficio]", `y tú ${lleno(c.beneficio_tu) ? c.beneficio_tu.trim() : "[beneficio]"}`);
  return quitarLineasVacias(t);
}

/** Quita líneas que quedaron vacías de más (nunca deja más de una línea en blanco seguida). */
export const quitarLineasVacias = (t) => String(t).split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n{3,}/g, "\n\n").trim();

// ── Encuesta ──
const NO_EXPERIENCIA = /asistencia|seguro|gu[ií]a|transporte/i;
/** Experiencias sugeridas para la encuesta: las actividades de la cotización (sin habitaciones, seguros ni guía). */
export function experienciasDeCotizacion(cot) {
  const vistos = new Set();
  return (cot?.items || [])
    .filter((i) => i.unidad !== "habitacion_noche" && i.unidad !== "persona_dia" && !NO_EXPERIENCIA.test(i.actividad || ""))
    .map((i) => String(i.actividad || "").trim())
    .filter((x) => x && !vistos.has(normalizar(x)) && vistos.add(normalizar(x)));
}

export const HABITACIONES_ENCUESTA = ["Mariposa", "Esmeralda", "Colibrí", "Orquídea", "Ancestros"];
const CINCO = "de 1 (muy malo) a 5 (excelente)";

/**
 * Preguntas del formulario (los textos exactos que se acordaron). El Apps Script las crea en este orden.
 * tipo: texto · parrafo · fecha · opcion · cuadricula (filas, escala 1–5) · escala (desde, hasta)
 */
export function preguntasEncuesta({ hospedaje = false, experiencias = [], aliados = [] } = {}) {
  const p = [
    { tipo: "texto", titulo: "Nombre", obligatoria: true },
    { tipo: "texto", titulo: "Número de celular" },
    { tipo: "texto", titulo: "Correo electrónico" },
    { tipo: "fecha", titulo: "Fecha de tu visita", obligatoria: true },
    { tipo: "opcion", titulo: "¿Autorizas el uso de las imágenes de tu visita en campañas de promoción del turismo del Valle de Tenza que realice Earth Park?", opciones: ["Sí", "No"] },
    { tipo: "opcion", titulo: "¿Cómo supiste de Earth Park?", opciones: ["Instagram", "TikTok", "Facebook", "Google Maps", "Me lo recomendó un amigo o familiar", "Mi empresa o grupo lo organizó", "Otro"] },
    { tipo: "texto", titulo: "Si alguien te recomendó Earth Park, ¿quién fue?" },
    { tipo: "cuadricula", titulo: `Califica ${CINCO}`, filas: ["Atención por WhatsApp al cotizar y reservar", "Plan ajustado a lo que buscabas", "Claridad de la información para llegar y qué llevar"] },
  ];
  if (hospedaje) {
    p.push({ tipo: "opcion", titulo: "¿Dónde te hospedaste?", opciones: HABITACIONES_ENCUESTA });
    p.push({ tipo: "cuadricula", titulo: `Califica tu hospedaje ${CINCO}`, filas: ["Comodidad de la cama y el descanso", "Limpieza", "Baño y agua caliente", "Tranquilidad y entorno"] });
  }
  const exps = [...experiencias, ...aliados].map((x) => String(x || "").trim()).filter(Boolean);
  if (exps.length) p.push({ tipo: "cuadricula", titulo: `Califica cada experiencia ${CINCO}`, filas: exps, obligatoria: false });
  p.push(
    { tipo: "cuadricula", titulo: `Califica la operación ${CINCO}`, filas: ["Puntualidad de las actividades", "Sabor y cantidad de la comida", "Seguridad durante las actividades", "Amabilidad del equipo"] },
    { tipo: "escala", titulo: "¿Qué tan satisfecho quedaste con tu experiencia en Earth Park?", desde: 1, hasta: 10 },
    { tipo: "opcion", titulo: "¿Recibiste lo que te prometimos al reservar?", opciones: ["Sí, todo", "En parte", "No"] },
    { tipo: "escala", titulo: "¿Qué tan probable es que recomiendes Earth Park a un amigo o familiar?", desde: 0, hasta: 10 },
    { tipo: "parrafo", titulo: "¿Qué fue lo que más disfrutaste?" },
    { tipo: "parrafo", titulo: "¿Qué mejorarías de tu visita?" },
    { tipo: "opcion", titulo: "¿Te gustaría volver a Earth Park?", opciones: ["Sí, al mismo plan", "Sí, a otro plan", "No por ahora"] },
    { tipo: "opcion", titulo: "¿Te gustaría recibir por WhatsApp novedades y beneficios para tu regreso?", opciones: ["Sí", "No"] },
    { tipo: "parrafo", titulo: "Agradecemos tus comentarios que podamos publicar en redes sociales", obligatoria: false },
  );
  return p;
}

// ── Resultados de la encuesta de una reserva ──
/** Clave anónima de una persona (no se guarda su nombre ni su teléfono en la reserva). */
export function claveAnonima(r) {
  const s = `${normalizar(r.nombre)}|${String(r.celular || "").replace(/\D/g, "")}|${r.marca || ""}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return `p${h.toString(36)}`;
}

/**
 * respuestas: las de parsearEncuestas filtradas por la pestaña de la reserva.
 * Devuelve respuestas vs. personas, satisfacción promedio, comentarios y quién calificó 6 o menos (para llamarlo).
 */
export function resultadosReserva(respuestas = [], personas = 0) {
  const sats = respuestas.map((r) => r.satisfaccion).filter((v) => v != null);
  const npss = respuestas.map((r) => r.nps).filter((v) => v != null);
  const prom = (xs) => (xs.length ? Math.round((xs.reduce((s, v) => s + v, 0) / xs.length) * 10) / 10 : null);
  const bajas = respuestas
    .filter((r) => (r.satisfaccion != null && r.satisfaccion <= 6) || (r.nps != null && r.nps <= 6))
    .map((r) => ({ clave: claveAnonima(r), nombre: r.nombre || "Sin nombre", celular: r.celular || "", satisfaccion: r.satisfaccion, nps: r.nps }));
  const comentarios = respuestas.flatMap((r) => [r.favorita, ...(r.textos || []).map((t) => t.texto)].filter((x) => x && String(x).trim()).map((x) => String(x).trim()));
  return {
    respuestas: respuestas.length,
    personas: Number(personas) || 0,
    satisfaccion: prom(sats),
    nps: prom(npss),
    bajas,
    comentarios: [...new Set(comentarios)],
  };
}

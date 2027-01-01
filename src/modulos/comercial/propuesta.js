// Textos y piezas de la propuesta que se personalizan en cada cotización: título, celebración, recorridos a elección,
// qué incluye, plazo y regla de cambio de fecha. Funciones puras (sin React ni Supabase) para poder probarlas.
// Se guardan en cotizaciones.cliente.propuesta (igual que fechas_texto y grupo_texto), así no hace falta tocar la base de datos.
import { CODIGO_GUIA, plural } from "./calculo";

/** Línea de la celebración (pastel, vino, decoración…): va en su propia tarjeta y suma aparte en la inversión. */
export const CODIGO_CELEBRACION = "CEL";
export const esCelebracion = (it) => it?.codigo === CODIGO_CELEBRACION;

export const celebracionNueva = (dia = 1) => ({
  dia, codigo: CODIGO_CELEBRACION, actividad: "Celebración de cumpleaños", unidad: "grupo_dia", precio: 0, costo: null, oculto: true,
  especial: { titulo: "La celebración", lineas: ["Cena en Earth Park, rodeados de naturaleza", "Pastel de cumpleaños", "Vino para el brindis", "Decoración especial para la ocasión"] },
});

// Fotos con las que arrancan la celebración y los recorridos (se cambian en cada cotización)
export const FOTO_CELEBRACION = "cotizacion/noche-luces.jpg";
export const FOTOS_RECORRIDOS = ["cotizacion/cascada-2.jpg", "cotizacion/grupo-mirador.jpg"];

export const opcionesNuevas = (dia = 2) => ({
  dia,
  nota: "El valor del plan es el mismo con cualquiera de los recorridos.",
  lista: [
    { titulo: "Quebrada El Dátil", duracion: "2 horas aprox.", texto: "Senderismo acuático por la quebrada, con guía y refrigerio." },
    { titulo: "Casa campesina y mirador", duracion: "2 horas aprox.", texto: "Caminata hasta una casa campesina y su mirador, con guía y refrigerio." },
  ],
});

/** Actividades que se muestran en la tarjeta del día (sin habitaciones, celebración ni líneas que solo llevan valor). */
export const nombresDelDia = (d) => (d?.lineas || []).filter((l) => l.unidad !== "habitacion_noche" && !l.oculto).map((l) => l.actividad);

export const llevaGuia = (cot, t) => t.guia > 0 || (cot.items || []).some((i) => i.codigo === CODIGO_GUIA);

// ── Regla de cambio de fecha ──
export const DIAS_SIN_CAMBIO = 7;
export const POLITICA_CERCANA = "Por la cercanía de las fechas, una vez realizado el pago no es posible cambiar las fechas de la reserva.";
export const POLITICA_NORMAL = "Si necesitan cambiar la fecha con más de 7 días de anticipación, la movemos sin costo. Con menos de 72 horas se retiene el anticipo.";

const utc = (iso) => { const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number); return Date.UTC(a, m - 1, d); };
export const hoyColombia = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });

/** Si faltan 7 días o menos para la llegada, no hay cambio de fecha; si falta más, la regla normal. */
export function politicaCambio(llegada, hoy = hoyColombia()) {
  if (!llegada) return POLITICA_NORMAL;
  return (utc(llegada) - utc(hoy)) / 86400000 <= DIAS_SIN_CAMBIO ? POLITICA_CERCANA : POLITICA_NORMAL;
}

// ── Plazo para confirmar ──
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2027-01-02T12:00" → "Sábado 2 de enero · 12:00 m." */
export function plazoTexto(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(valor || "");
  if (!m) return "";
  const f = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
  const fecha = `${DIAS[f.getUTCDay()]} ${f.getUTCDate()} de ${MESES[f.getUTCMonth()]}`;
  if (m[4] == null) return fecha;
  const h = +m[4];
  const sufijo = h === 12 && m[5] === "00" ? "m." : h < 12 ? "a. m." : "p. m.";
  return `${fecha} · ${h % 12 || 12}:${m[5]} ${sufijo}`;
}

// ── Qué incluye ──
const unir = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** Texto automático de "Incluye", armado con lo que trae la cotización. Se puede reemplazar a mano. */
export function incluyeTexto(cot, plan, t) {
  const noches = Number(cot.noches) || Number(plan?.noches) || 0;
  const personas = (Number(cot.adultos) || 0) + (Number(cot.ninos5) || 0) + (Number(cot.menores5) || 0);
  const opciones = cot.cliente?.propuesta?.opciones;
  const partes = [
    noches ? `hospedaje ${plural(noches, "noche", "noches")} para ${plural(personas, "persona", "personas")}` : "",
    "todas las actividades del plan, día a día",
    opciones?.lista?.length ? `un recorrido a elección el día ${opciones.dia}` : "",
    ...(cot.items || []).filter(esCelebracion).map((c) => c.actividad.charAt(0).toLowerCase() + c.actividad.slice(1)),
    llevaGuia(cot, t) ? `guía turístico profesional${t.dias > 1 && (t.diasGuia >= t.dias || !t.guia) ? ` los ${t.dias} días` : ""}` : "",
    (cot.items || []).some((i) => i.unidad === "persona_dia") ? "seguro turístico" : "",
  ].filter(Boolean);
  const s = `${unir(partes)}.`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "con hospedaje, guía y celebración" */
export function resumenIncluye(cot, plan, t) {
  const p = [
    Number(plan?.noches) || t.habitaciones > 0 ? "hospedaje" : "",
    llevaGuia(cot, t) ? "guía" : "",
    (cot.items || []).some(esCelebracion) ? "celebración" : "",
  ].filter(Boolean);
  return p.length ? `, con ${unir(p)}` : "";
}

// ── Reparto en hojas ── (medidas en mm, aproximadas por lo alto)
const filasDe = (nombres, dos) => {
  const f = nombres.reduce((s, x) => s + Math.ceil(String(x).length / (dos ? 32 : 70)), 0);
  return dos ? Math.ceil(f / 2) + 1 : f;
};
export const enDosColumnas = (nombres) => nombres.length > 4;
export const altoTarjeta = (nombres, minimo = 44) => Math.max(minimo, 14 + filasDe(nombres, enDosColumnas(nombres)) * 4.9) + 3.5;

/**
 * Reparte las tarjetas (días y celebración) en hojas para que nada se corte.
 * @returns {{ compacto, hojas: number[][], conOpciones: number }} índices de las tarjetas de cada hoja; conOpciones = hoja donde van los recorridos (-1 si no hay)
 */
export function repartirHojas(tarjetas, mensaje = "", opciones = 0) {
  const lineasMsg = Math.ceil(String(mensaje).length / 82);
  const altos = tarjetas.map((n) => altoTarjeta(n));
  const compactos = tarjetas.map((n) => altoTarjeta(n, 38) - 1);
  const suma = (xs) => xs.reduce((a, b) => a + b, 0);
  const libre = 297 - 11 - 112 - 24 - 7 - 14 - lineasMsg * 6;
  const libreCompacto = 297 - 11 - 82 - 24 - 5 - 13 - lineasMsg * 5.5;
  const todas = tarjetas.map((_, i) => i);
  const altoOpciones = opciones ? 105 : 0;

  if (!opciones && suma(altos) <= libre) return { compacto: false, hojas: [todas], conOpciones: -1 };
  if (!opciones && suma(compactos) <= libreCompacto) return { compacto: true, hojas: [todas], conOpciones: -1 };

  const hojas = [[]];
  let queda = libre;
  for (const i of todas) {
    // la primera hoja siempre lleva al menos una tarjeta
    if (altos[i] > queda && !(hojas.length === 1 && !hojas[0].length)) { hojas.push([]); queda = 250; }
    hojas[hojas.length - 1].push(i);
    queda -= altos[i];
  }
  if (!opciones) return { compacto: false, hojas, conOpciones: -1 };
  if (hojas.length === 1 || queda < altoOpciones) hojas.push([]);
  return { compacto: false, hojas, conOpciones: hojas.length - 1 };
}

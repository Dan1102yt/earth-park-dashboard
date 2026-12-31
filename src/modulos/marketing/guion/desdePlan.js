// Pasar lo que ya se planeó a "Video con guion", sin cambiarlo. Funciones puras (tests/desdePlan.test.js).
import { aReloj } from "./linea";

const limpio = (s) => String(s || "").replace(/\*/g, "").trim();
const norm = (s) => limpio(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ ]/g, "").replace(/\s+/g, " ").trim();
const segundosDe = (texto) => Math.max(4, Math.ceil(limpio(texto).split(/\s+/).filter(Boolean).length / 2.6));

/** Pone tiempos seguidos según lo largo de cada locución (unas 2,6 palabras por segundo, mínimo 4 s). */
export function ponerTiempos(escenas) {
  let t = 0;
  return escenas.map((e) => {
    const desde = t;
    t += segundosDe(e.locucion);
    return { ...e, desde: aReloj(desde), hasta: aReloj(t) };
  });
}

/** Lo guardado con cualquier herramienta → proyecto de "Video con guion". null si no es un guion de video. */
export function aGuion(resultado, modo) {
  if (!resultado?.escenas?.length) return null;
  if (modo === "guion_propio") return resultado;
  return modo === "cine" || modo === "video" ? cineAGuion(resultado) : null;
}

/** Parte del pedido a la IA con lo que ya se aprobó (y el guion que ya existe, si lo hay), para cine y animados. */
export function bloquePlaneado(pieza, base) {
  if (!pieza && !base) return "";
  const { gancho, pilar, objetivo } = pieza?.propuesta || {};
  const escenas = (base?.escenas || []).filter((e) => !e.cierre && e.locucion?.trim());
  const cierre = (base?.escenas || []).find((e) => e.cierre && e.locucion?.trim());
  return `

YA APROBADO POR OSCAR (manda sobre todo lo anterior; no lo cambies por otra idea):
${[pieza?.tema && `- Tema: ${pieza.tema}`, gancho && !escenas.length && `- Gancho: la narración de la escena 1 es exactamente "${limpio(gancho)}"`, pilar && `- Pilar: ${pilar}`, objetivo && `- Objetivo: ${objetivo}`].filter(Boolean).join("\n")}${escenas.length ? `
- El guion ya está escrito. Usa exactamente estas ${escenas.length} escenas, en este orden y con esta narración palabra por palabra (sin importar cuántas escenas o palabras se pedían antes); tú solo creas lo visual:
${escenas.map((e, i) => `${i + 1}. ${limpio(e.locucion)}`).join("\n")}${cierre ? `\n- Narración del cierre: ${limpio(cierre.locucion)}` : ""}` : ""}`;
}

/** Asegura que el guion de cine o animado diga lo ya aprobado, aunque la IA lo haya cambiado. */
export function conservarPlaneado(g, pieza, base) {
  const escenas = (base?.escenas || []).filter((e) => !e.cierre && e.locucion?.trim());
  if (escenas.length) {
    if (g.escenas.length !== escenas.length) throw new Error("La IA cambió el número de escenas de tu guion. Intenta de nuevo.");
    const cierre = base.escenas.find((e) => e.cierre && e.locucion?.trim());
    const igual = (narracion, locucion) => (norm(narracion) === norm(locucion) ? narracion : limpio(locucion)); // conserva los *resaltados*
    return {
      ...g, escenas: g.escenas.map((e, i) => ({ ...e, narracion: igual(e.narracion, escenas[i].locucion) })),
      ...(cierre && g.cta ? { cta: { ...g.cta, narracion: igual(g.cta.narracion, cierre.locucion) } } : {}),
    };
  }
  const gancho = limpio(pieza?.propuesta?.gancho);
  if (!gancho || norm(g.escenas[0].narracion).includes(norm(gancho))) return g;
  return { ...g, escenas: [{ ...g.escenas[0], narracion: gancho }, ...g.escenas.slice(1)] };
}

/**
 * Guion de "Videos cinematográficos" o "Videos animados" → proyecto de "Video con guion".
 * La narración, el cierre y el caption quedan iguales. Solo pasan las fotos reales: las imágenes IA no.
 */
export function cineAGuion(cine) {
  const escenas = (cine?.escenas || []).map((e) => {
    const v = e.visual || {};
    return { toma: v.modo === "foto" ? (v.categoria_foto || "") : (v.prompt || ""), locucion: limpio(e.narracion || e.texto), texto: limpio(e.texto),
      fotos: v.modo === "foto" && v.fotograma_url ? [v.fotograma_url] : [] };
  });
  const cta = cine?.cta;
  if (cta?.palabra || cta?.narracion || cta?.texto) {
    escenas.push({ toma: "", locucion: limpio(cta.narracion || cta.texto), texto: limpio(cta.texto), fotos: [], cierre: true });
  }
  return {
    titulo: cine?.titulo || "Video", cta: cta?.palabra ? `Comenta ${cta.palabra}` : "Reserva tu cupo",
    musica_sugerida: cine?.musica || "", caption: cine?.caption || "", hashtags: cine?.hashtags || [],
    escenas: ponerTiempos(escenas),
  };
}

/** El gancho que Oscar aprobó es lo primero que se dice: si la IA lo cambió, se devuelve al aprobado. */
export function respetarGancho(escenas, gancho) {
  const g = limpio(gancho);
  if (!g || !escenas?.length || norm(escenas[0].locucion).includes(norm(g))) return escenas;
  return [{ ...escenas[0], locucion: g }, ...escenas.slice(1)];
}

/** ¿El proyecto todavía no tiene nada escrito? */
export const estaVacio = (p) => !(p?.escenas || []).some((e) => e.locucion?.trim() || e.texto?.trim() || e.fotos?.length);

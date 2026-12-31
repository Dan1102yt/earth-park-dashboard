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

/**
 * Guion de "Videos cinematográficos" → proyecto de "Video con guion".
 * La narración, el cierre y el caption quedan iguales. Solo pasan las fotos reales: las imágenes IA no.
 */
export function cineAGuion(cine) {
  const escenas = (cine?.escenas || []).map((e) => {
    const v = e.visual || {};
    return { toma: v.modo === "foto" ? (v.categoria_foto || "") : (v.prompt || ""), locucion: limpio(e.narracion), texto: "",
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

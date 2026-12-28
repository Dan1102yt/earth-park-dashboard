// Postvisita: lectura de la cotización de la reserva, creación de la encuesta (Worker) y lectura de respuestas.
import { supabase } from "../../compartido/lib/supabaseClient";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev";

/** La cotización de donde salió la reserva (para el teléfono y las experiencias). */
export async function cargarCotizacion(reserva) {
  if (!supabase || !reserva) return null;
  let q = supabase.from("cotizaciones").select("*");
  if (reserva.cotizacion_id) q = q.eq("id", reserva.cotizacion_id);
  else if (reserva.cotizacion_numero) q = q.eq("numero", reserva.cotizacion_numero);
  else return null;
  const { data, error } = await q.maybeSingle();
  return error ? null : data;
}

/** Crea el formulario con el Apps Script (a través del Worker; la clave nunca llega al navegador). */
export async function crearEncuesta({ reserva_id, titulo, pestaña, preguntas }) {
  const r = await fetch(`${WORKER_URL}/encuestas/crear`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reserva_id, titulo, pestaña, preguntas }),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok || datos.error) throw new Error(datos.error || `Error ${r.status} al crear la encuesta`);
  return datos; // { url, url_editar, pestaña, ya_existia }
}

/** Todas las pestañas de la hoja de respuestas (la misma ruta que usa Encuestas). */
export async function leerPestañas() {
  const r = await fetch(`${WORKER_URL}/sheets/read-encuestas`);
  const datos = await r.json().catch(() => ({}));
  if (!r.ok || datos.error) throw new Error(datos.error || `Error ${r.status}`);
  return datos.pestañas || [];
}

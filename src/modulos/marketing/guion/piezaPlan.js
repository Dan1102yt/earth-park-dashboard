// La pieza del plan de la Oficina que se está produciendo (Video con guion, Videos cinematográficos o Animados).
import { supabase } from "../../../compartido/lib/supabaseClient";
import { aGuion } from "./desdePlan";

const leerUno = async (consulta) => {
  const { data, error } = await consulta;
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data[0] : data) || null;
};
const leerResultado = (id) => leerUno(supabase.from("marketing_agente").select("*").eq("id", id).maybeSingle());

export const leerPieza = (id) => (supabase && id ? leerUno(supabase.from("contenido_plan").select("*").eq("id", id).maybeSingle()) : Promise.resolve(null));

/** Con qué herramienta se está haciendo la pieza: "guion_propio" | "cine" | "video" (animado) | null */
export async function modoDePieza(pieza) {
  if (!supabase || !pieza?.resultado_id) return null;
  return (await leerUno(supabase.from("marketing_agente").select("modo").eq("id", pieza.resultado_id).maybeSingle()))?.modo || null;
}

/**
 * Busca lo que ya existe de la pieza para la herramienta `modo`, para seguir con eso y no empezar otro video:
 *   propio → lo que ya se hizo con esta herramienta
 *   base   → el guion hecho con otra herramienta, en formato de Video con guion (para conservar las mismas palabras)
 * origenId: guion guardado del que se parte cuando no se viene del plan.
 */
export async function buscarTrabajo({ planId = null, origenId = null, modo }) {
  if (!supabase) throw new Error("Supabase no está configurado");
  const pieza = planId ? await leerPieza(planId)
    : origenId ? await leerUno(supabase.from("contenido_plan").select("*").eq("resultado_id", origenId).neq("estado", "descartada").limit(1)) : null;
  if (planId && !pieza) throw new Error("No se encontró esa pieza en el plan.");
  const hecho = pieza?.resultado_id ? await leerResultado(pieza.resultado_id) : null;
  if (hecho?.modo === modo) return { pieza, propio: hecho, base: null };
  const propio = pieza ? await leerUno(supabase.from("marketing_agente").select("*").eq("modo", modo)
    .eq("resultado->>plan_id", String(pieza.id)).order("creado_at", { ascending: false }).limit(1)) : null;
  if (propio) return { pieza, propio, base: null };
  const otro = hecho || (origenId ? await leerResultado(origenId) : null);
  return { pieza, propio: null, base: otro ? aGuion(otro.resultado, otro.modo) : null };
}

/** Liga el video guardado a su pieza. Las que siguen "Por aprobar" (o ya están listas) no cambian de estado. */
export async function marcarEnProduccion(planId, filaId) {
  if (!supabase || !planId || !filaId) return;
  const { error } = await supabase.from("contenido_plan")
    .update({ estado: "en_produccion", resultado_id: filaId, actualizado_at: new Date().toISOString() })
    .eq("id", planId).in("estado", ["aprobada", "en_produccion"]);
  if (error) throw new Error(error.message);
}

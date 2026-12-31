// La pieza del plan de la Oficina que se está haciendo en "Video con guion".
import { supabase } from "../../../compartido/lib/supabaseClient";

const MODO = "guion_propio";
const leerUno = async (consulta) => {
  const { data, error } = await consulta;
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data[0] : data) || null;
};

export const leerPieza = (id) => (supabase && id ? leerUno(supabase.from("contenido_plan").select("*").eq("id", id).maybeSingle()) : Promise.resolve(null));

/**
 * Busca lo que ya existe de la pieza, para seguir con eso y no empezar otro video:
 *   proyecto → el video con guion ya guardado · cine → el guion hecho en Videos cinematográficos
 */
export async function buscarTrabajo({ planId = null, cineId = null }) {
  if (!supabase) throw new Error("Supabase no está configurado");
  const resultado = (id) => leerUno(supabase.from("marketing_agente").select("*").eq("id", id).maybeSingle());
  const pieza = planId ? await leerPieza(planId)
    : cineId ? await leerUno(supabase.from("contenido_plan").select("*").eq("resultado_id", cineId).neq("estado", "descartada").limit(1)) : null;
  if (planId && !pieza) throw new Error("No se encontró esa pieza en el plan.");
  const hecho = pieza?.resultado_id ? await resultado(pieza.resultado_id) : null;
  if (hecho?.modo === MODO) return { pieza, proyecto: hecho, cine: null };
  const proyecto = pieza ? await leerUno(supabase.from("marketing_agente").select("*").eq("modo", MODO)
    .eq("resultado->>plan_id", String(pieza.id)).order("creado_at", { ascending: false }).limit(1)) : null;
  if (proyecto) return { pieza, proyecto, cine: null };
  const cine = hecho?.modo === "cine" ? hecho : cineId ? await resultado(cineId) : null;
  return { pieza, proyecto: null, cine: cine?.modo === "cine" ? cine : null };
}

/** Liga el video guardado a su pieza. Las que siguen "Por aprobar" (o ya están listas) no cambian de estado. */
export async function marcarEnProduccion(planId, filaId) {
  if (!supabase || !planId || !filaId) return;
  const { error } = await supabase.from("contenido_plan")
    .update({ estado: "en_produccion", resultado_id: filaId, actualizado_at: new Date().toISOString() })
    .eq("id", planId).in("estado", ["aprobada", "en_produccion"]);
  if (error) throw new Error(error.message);
}

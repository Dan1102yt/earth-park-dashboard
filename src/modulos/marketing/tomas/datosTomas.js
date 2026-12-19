// Lista de tomas de cada pieza: vive en contenido_plan.propuesta.tomas (y la carpeta de Drive en propuesta.drive_tomas).
import { supabase } from "../../../compartido/lib/supabaseClient";
import { extraerObjetoJSON, llamarClaudeStream } from "../agente/agenteApi";
import { SISTEMA_AGENTE } from "../agente/agentePrompts";
import { MODELO_CLAUDE } from "../../../configuracion/modelosIA";
import { normalizarTomas } from "../../../compartido/utilidades/origenReservas";
import { promptListaTomas } from "../guion/guionPrompt";
import { lunesDe } from "../oficina/usePlan";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev";
const sb = () => {
  if (!supabase) throw new Error("Supabase no está configurado");
  return supabase;
};

/** Piezas del plan en las que tiene sentido grabar (reels aprobados o en producción, y las que ya tienen tomas). */
export async function piezasParaGrabar() {
  const desde = new Date(); desde.setDate(desde.getDate() - 60);
  const { data, error } = await sb().from("contenido_plan").select("*")
    .gte("semana", desde.toISOString().slice(0, 10)).neq("estado", "descartada")
    .order("fecha_publicacion", { ascending: true, nullsFirst: false });
  if (error) throw new Error(error.message);
  return (data || []).filter((f) => f.tipo === "reel" || f.propuesta?.tomas?.length);
}

/** Cambia campos dentro de propuesta sin pisar el resto (gancho, por qué, etc.). */
export async function actualizarPropuesta(id, parche) {
  const { data, error } = await sb().from("contenido_plan").select("propuesta").eq("id", id).single();
  if (error) throw new Error(error.message);
  const propuesta = { ...(data?.propuesta || {}), ...parche };
  const r = await sb().from("contenido_plan").update({ propuesta, actualizado_at: new Date().toISOString() }).eq("id", id);
  if (r.error) throw new Error(r.error.message);
  return propuesta;
}

export const guardarTomasEnPlan = (id, tomas) => actualizarPropuesta(id, { tomas: normalizarTomas(tomas) });

/** Pieza nueva para un video propio que todavía no estaba en el plan: queda "Por aprobar" en la Oficina. Recibe su código EP-xxx. */
export async function crearPiezaConTomas({ tema, tomas }) {
  const { data, error } = await sb().from("contenido_plan").insert({
    semana: lunesDe(), tipo: "reel", tema: (tema || "Video con guion").slice(0, 200), estado: "propuesta",
    propuesta: { origen: "video_con_guion", tomas: normalizarTomas(tomas) },
  }).select().single();
  if (error) throw new Error(error.message);
  return data;
}

/** Mateo arma la lista de tomas de una pieza del plan. */
export async function pedirTomasAMateo(fila, escenas = []) {
  const data = await llamarClaudeStream(WORKER_URL, {
    model: MODELO_CLAUDE, max_tokens: 4000, system: SISTEMA_AGENTE,
    messages: [{ role: "user", content: promptListaTomas({ tema: fila.tema, gancho: fila.propuesta?.gancho, tipo: fila.tipo, escenas }) }],
  });
  const obj = extraerObjetoJSON((data?.content || []).filter((b) => b.type === "text").map((b) => b.text).join(""));
  const tomas = normalizarTomas(obj?.tomas);
  if (!tomas.length) throw new Error("Mateo no devolvió tomas. Intenta de nuevo.");
  return tomas;
}

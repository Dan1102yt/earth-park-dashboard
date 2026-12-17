import { SISTEMA_AGENTE } from "./agentePrompts";
import { MODELO_CLAUDE } from "../../../configuracion/modelosIA";

const MODEL = MODELO_CLAUDE;

const WORKER_POR_DEFECTO = import.meta.env.VITE_WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev";

function limpiarMarkdown(texto) {
  return texto.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
}

export function extraerObjetoJSON(texto) {
  if (!texto) return null;
  const limpio = limpiarMarkdown(texto);
  try { return JSON.parse(limpio); } catch {}
  const ini = limpio.indexOf("{");
  const fin = limpio.lastIndexOf("}");
  if (ini !== -1 && fin > ini) {
    const trozo = limpio.slice(ini, fin + 1);
    try { return JSON.parse(trozo); } catch {}
    // Errores comunes del modelo: comas sobrantes antes de } o ]
    try { return JSON.parse(trozo.replace(/,\s*([}\]])/g, "$1")); } catch {}
  }
  return null;
}

/**
 * Llama a Claude a través del Worker de Cloudflare (ruta por defecto = proxy a Anthropic).
 * Si usaWeb es true, activa la herramienta de búsqueda web del lado de Anthropic.
 */
export async function llamarAgente(workerUrl, modo, tema, ctx = {}) {
  const body = {
    model: MODEL,
    max_tokens: modo.usaWeb ? 12000 : 10000, // solo se cobra lo que de verdad escribe
    system: SISTEMA_AGENTE,
    messages: [{ role: "user", content: modo.construirPrompt(tema.trim(), ctx) }],
  };
  if (modo.usaWeb) {
    body.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 8 }];
  }

  const data = await llamarClaudeStream(workerUrl, body);
  // Con búsqueda web la respuesta trae varios bloques; unimos solo los de texto.
  const texto = (data?.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  if (!texto) throw new Error("Respuesta vacía del modelo");

  if (modo.formato === "json") {
    const obj = extraerObjetoJSON(texto);
    if (!obj) throw new Error("No se pudo interpretar la respuesta. Primeros 300 caracteres: " + texto.substring(0, 300));
    return obj;
  }
  return texto;
}

/**
 * Llamada a Claude en modo "stream": la respuesta llega por partes, así Cloudflare no corta
 * las tareas largas (búsquedas web) con el error 524 de los 100 segundos.
 * Devuelve { content: [...] } igual que una respuesta normal.
 */
export async function llamarClaudeStream(workerUrl, cuerpo, reintento = true) {
  const r = await leerStream(workerUrl, cuerpo);
  const hayTexto = r.content.some((b) => b.type === "text" && b.text?.trim());
  // Si el modelo se quedó sin espacio antes de escribir (por ejemplo pensando), se repite una vez con más margen.
  if (!hayTexto && r.stop_reason === "max_tokens" && reintento) {
    const max = Math.min(32000, Math.max(8000, (cuerpo.max_tokens || 4096) * 3));
    return llamarClaudeStream(workerUrl, { ...cuerpo, max_tokens: max }, false);
  }
  if (!hayTexto) {
    const motivo = {
      max_tokens: "se quedó sin espacio para responder",
      refusal: "no quiso responder ese pedido",
      pause_turn: "dejó la búsqueda a medias",
    }[r.stop_reason] || (r.stop_reason ? `terminó con "${r.stop_reason}"` : "no envió texto");
    throw new Error(`La IA respondió vacío (${motivo}). Intenta de nuevo; si se repite, acorta el pedido.`);
  }
  return r;
}

async function leerStream(workerUrl, cuerpo) {
  let res;
  try {
    res = await fetch(workerUrl || WORKER_POR_DEFECTO, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODELO_CLAUDE, ...cuerpo, stream: true }),
    });
  } catch {
    throw new Error("No hubo respuesta del servidor. Revisa tu internet e intenta de nuevo.");
  }
  if (!res.ok || !res.body) throw new Error(`Worker error ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  const bloques = [];
  let stopReason = null;
  const lector = res.body.getReader();
  const dec = new TextDecoder();
  let resto = "";
  const procesar = (linea) => {
    if (!linea.startsWith("data:")) return;
    let ev;
    try { ev = JSON.parse(linea.slice(5).trim()); } catch { return; }
    if (ev.type === "content_block_start") bloques[ev.index] = { ...ev.content_block, ...(ev.content_block.type === "text" ? { text: ev.content_block.text || "" } : {}) };
    else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && bloques[ev.index]) bloques[ev.index].text += ev.delta.text;
    else if (ev.type === "message_delta" && ev.delta?.stop_reason) stopReason = ev.delta.stop_reason;
    else if (ev.type === "error") throw new Error(ev.error?.message || "Error de Claude");
  };
  for (;;) {
    const { value, done } = await lector.read();
    if (done) break;
    resto += dec.decode(value, { stream: true });
    const lineas = resto.split("\n");
    resto = lineas.pop();
    lineas.forEach(procesar);
  }
  if (resto) procesar(resto);
  return { content: bloques.filter(Boolean), stop_reason: stopReason };
}

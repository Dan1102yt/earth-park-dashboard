// Lectura y escritura de Precios y Cotizaciones en Supabase (tablas de base-de-datos/08).
import { supabase } from "../../compartido/lib/supabaseClient";
import { siguienteNumero, numeroDelPdf } from "./calculo";
import { completarOrigen, detectarCodigo } from "../../compartido/utilidades/origenReservas";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev";
const BASE = import.meta.env.BASE_URL || "/";

function revisar({ data, error }) {
  if (error) {
    if (/relation .* does not exist|Could not find the table/i.test(error.message)) {
      throw new Error("Faltan las tablas de precios. Corre base-de-datos/08 y privado/08 en Supabase → SQL Editor.");
    }
    throw new Error(error.message);
  }
  return data;
}
const sb = () => {
  if (!supabase) throw new Error("Supabase no está configurado");
  return supabase;
};

export const cargarCatalogo = async () => revisar(await sb().from("catalogo").select("*").order("orden"));
export const cargarPlanes = async () => revisar(await sb().from("planes_venta").select("*").eq("activo", true).order("orden"));
export const cargarDescuentos = async () => revisar(await sb().from("descuentos_cliente").select("*").order("orden"));

export async function guardarCatalogo(item, quien) {
  const fila = { ...item, actualizado_at: new Date().toISOString(), actualizado_por: quien || null };
  return revisar(await sb().from("catalogo").upsert(fila).select().single());
}
export const borrarCatalogo = async (codigo) => revisar(await sb().from("catalogo").delete().eq("codigo", codigo));

export async function guardarPlan(plan) {
  const { id, itinerario, fotos, mensaje, precio_referencia } = plan;
  return revisar(await sb().from("planes_venta")
    .update({ itinerario, fotos, mensaje, precio_referencia, actualizado_at: new Date().toISOString() })
    .eq("id", id).select().single());
}

export const guardarDescuento = async (d) => revisar(await sb().from("descuentos_cliente").upsert(d).select().single());

export const listarCotizaciones = async () =>
  completarOrigenWhatsApp(revisar(await sb().from("cotizaciones").select("*").order("creado_at", { ascending: false }).limit(200)));

// ── Origen de las reservas (base-de-datos/13_origen_reservas.sql) ──
const faltaOrigen = (msg) => /column .* does not exist|Could not find the .* column|relation .* does not exist|Could not find the table/i.test(msg || "");
export const MENSAJE_FALTA_13 = "Faltan las columnas de origen de reservas. Corre base-de-datos/13_origen_reservas.sql en Supabase → SQL Editor.";

/** Piezas del plan con su código EP-xxx (para el informe y para deducir el canal). */
export async function cargarPiezas() {
  const { data, error } = await sb().from("contenido_plan")
    .select("id, codigo, tema, tipo, estado, palabra_clave, tiktok_estado, ig_media_id, fecha_publicacion")
    .not("codigo", "is", null).order("codigo", { ascending: false }).limit(500);
  if (error) throw new Error(faltaOrigen(error.message) ? MENSAJE_FALTA_13 : error.message);
  return data || [];
}

export async function cargarGastos() {
  const { data, error } = await sb().from("pauta_gasto").select("*").order("mes", { ascending: false }).order("creado_at", { ascending: false }).limit(500);
  if (error) throw new Error(faltaOrigen(error.message) ? MENSAJE_FALTA_13 : error.message);
  return data || [];
}
export const guardarGasto = async (g) => revisar(await sb().from("pauta_gasto").insert(g).select().single());
export const borrarGasto = async (id) => revisar(await sb().from("pauta_gasto").delete().eq("id", id));

/** Cotizaciones creadas en un mes ("2026-12"), en hora de Colombia. */
export async function cotizacionesDelMes(mes) {
  const [y, m] = mes.split("-").map(Number);
  const siguiente = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}`;
  const { data, error } = await sb().from("cotizaciones").select("*")
    .gte("creado_at", `${mes}-01T00:00:00-05:00`).lt("creado_at", `${siguiente}-01T00:00:00-05:00`).limit(1000);
  if (error) throw new Error(error.message);
  return completarOrigenWhatsApp(data || []);
}

/**
 * Cotizaciones que armó el agente de WhatsApp (origen = whatsapp): si el primer mensaje del cliente trae EP-xxx,
 * llena pieza y canal solos y lo guarda. Si aún no se corrió el SQL 13, las deja como están.
 */
export async function completarOrigenWhatsApp(cots = []) {
  const pendientes = cots.filter((c) => c.origen === "whatsapp" && !(c.pieza_codigo && c.canal) && detectarCodigo(c.mensaje_inicial || c.cliente?.mensaje_inicial));
  if (!pendientes.length) return cots;
  try {
    const [piezas, gastos] = await Promise.all([cargarPiezas(), cargarGastos()]);
    const cambios = new Map();
    for (const c of pendientes) {
      const cambio = completarOrigen(c, { piezas, gastos });
      if (!Object.keys(cambio).length) continue;
      const { error } = await sb().from("cotizaciones").update(cambio).eq("id", c.id);
      if (!error) cambios.set(c.id, cambio);
    }
    return cots.map((c) => (cambios.has(c.id) ? { ...c, ...cambios.get(c.id) } : c));
  } catch {
    return cots;
  }
}

// ── Habitaciones, noches y canal "Voz a voz" (base-de-datos/14_habitaciones_y_postvisita.sql) ──
export const MENSAJE_FALTA_14 = "Faltan las columnas de habitaciones. Corre base-de-datos/14_habitaciones_y_postvisita.sql en Supabase → SQL Editor.";

/** Número para una cotización: el del PDF subido si está libre; si no, el que sigue. */
async function asignarNumero(cot) {
  const [ultima] = revisar(await sb().from("cotizaciones").select("numero").order("numero", { ascending: false }).limit(1));
  const delPdf = numeroDelPdf(cot, ultima?.numero);
  if (delPdf) {
    const usada = revisar(await sb().from("cotizaciones").select("id").eq("numero", delPdf).limit(1));
    if (!usada.length) return delPdf;
  }
  return cot.numero || siguienteNumero(ultima?.numero);
}

export async function guardarCotizacion(cot, intentos = 3) {
  const fila = { ...cot, actualizado_at: new Date().toISOString() };
  if (!fila.id) delete fila.id;
  // Nueva, o leída de un PDF cuando el panel aún numeraba por debajo de 100. Las reservadas no cambian: su reserva y sus egresos usan el número.
  const pendiente = !fila.numero || (fila.numero < 100 && fila.estado !== "reservada" && !!fila.cliente?.propuesta?.numero_pdf);
  if (pendiente) fila.numero = await asignarNumero(fila);
  // habitaciones y noches solo se envían si la cotización las usa (sin ellas se puede guardar aunque falte el SQL 14)
  const r = await sb().from("cotizaciones").upsert(fila).select().single();
  // Otra persona guardó al mismo tiempo y tomó ese número: se busca el siguiente
  if (pendiente && intentos > 1 && r.error?.code === "23505" && /numero/.test(r.error.message)) return guardarCotizacion(cot, intentos - 1);
  if (r.error && faltaOrigen(r.error.message) && /habitaciones|noches/.test(r.error.message)) throw new Error(MENSAJE_FALTA_14);
  if (r.error && /cotizaciones_canal_valido/.test(r.error.message)) throw new Error(MENSAJE_FALTA_14);
  if (r.error && faltaOrigen(r.error.message) && /canal|pieza_codigo|campana|mensaje_inicial/.test(r.error.message)) throw new Error(MENSAJE_FALTA_13);
  return revisar(r);
}

export async function subirPdf(blob, cot) {
  const ruta = `cotizaciones/${cot.numero}-${cot.id}.pdf`;
  const { error } = await sb().storage.from("videos").upload(ruta, blob, { upsert: true, contentType: "application/pdf" });
  if (error) throw new Error(`No se pudo guardar el PDF: ${explicarSubida(error.message)}`);
  return sb().storage.from("videos").getPublicUrl(ruta).data.publicUrl;
}

/** Guarda el PDF que se subió (hecho por fuera del panel). El nombre no lleva datos del cliente. */
export async function subirPdfOriginal(archivo) {
  const ruta = `cotizaciones/subidas/${crypto.randomUUID()}.pdf`;
  const { error } = await sb().storage.from("videos").upload(ruta, archivo, { contentType: "application/pdf" });
  if (error) throw new Error(`No se pudo guardar el PDF: ${explicarSubida(error.message)}`);
  return sb().storage.from("videos").getPublicUrl(ruta).data.publicUrl;
}

/** Traduce el error de Supabase cuando el bucket no acepta ese tipo de archivo. */
export const explicarSubida = (msg) =>
  /mime type/i.test(msg) ? "ese tipo de archivo aún no está permitido. Corre base-de-datos/10_bucket_imagenes_pdf.sql en Supabase." : msg;

// ── Fotos ──
// Una foto se guarda como:  "cotizacion/macanal.jpg" (incluida en el panel) · "drive:<id>" (Drive) · "https://..." (otra)
export const FOTOS_INCLUIDAS = [
  "macanal", "arbol-hollywood", "embalse-kayak", "lancha", "kayak", "mirador-luna", "mirador-luna-2", "grupo-mirador",
  "luna-atardecer", "cascada", "cascada-2", "paisaje", "paisaje-2", "grupo-campo", "hospedaje", "hospedaje-terraza",
  "hospedaje-2", "comida-montana", "hamburguesa", "mesa", "helado", "mariposa", "mariposa-2", "estacion-mariposa",
  "noche-mariposa", "noche-luces", "mineria", "pueblo", "tradicion", "taller-pintura",
].map((k) => `cotizacion/${k}.jpg`);

export function urlFoto(ref) {
  if (!ref) return "";
  if (ref.startsWith("drive:")) return `${WORKER_URL}/drive/image?id=${encodeURIComponent(ref.slice(6))}`;
  if (/^(https?:|data:|blob:)/.test(ref)) return ref;
  return `${BASE}${ref.replace(/^\//, "")}`;
}

/** Carga la foto y la recorta al tamaño pedido (como "cover"), para que el PDF no la deforme. */
export async function fotoRecortada(ref, ancho, alto) {
  const url = urlFoto(ref);
  if (!url) return "";
  const r = await fetch(url);
  if (!r.ok) throw new Error(`No se pudo cargar la foto (${r.status})`);
  const bmp = await createImageBitmap(await r.blob());
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho;
  lienzo.height = alto;
  const esc = Math.max(ancho / bmp.width, alto / bmp.height);
  const w = bmp.width * esc;
  const h = bmp.height * esc;
  lienzo.getContext("2d").drawImage(bmp, (ancho - w) / 2, (alto - h) / 2, w, h);
  return lienzo.toDataURL("image/jpeg", 0.86);
}

// ── Datos de la empresa (pagos, redes, logos) ──
export async function cargarEmpresa() {
  const { data, error } = await sb().from("datos_empresa").select("datos").eq("id", "principal").maybeSingle();
  if (error) return null; // si la tabla aún no existe, la propuesta sale con los datos iniciales
  return data?.datos || null;
}
export async function guardarEmpresa(datos) {
  return revisar(await sb().from("datos_empresa").upsert({ id: "principal", datos, actualizado_at: new Date().toISOString() }).select().single()).datos;
}
export async function subirLogo(clave, archivo) {
  const ext = (archivo.name.split(".").pop() || "png").toLowerCase();
  const ruta = `marca/logos/${clave}-${Date.now()}.${ext}`;
  const { error } = await sb().storage.from("videos").upload(ruta, archivo, { contentType: archivo.type || "image/png" });
  if (error) throw new Error(`No se pudo subir el logo: ${explicarSubida(error.message)}`);
  return sb().storage.from("videos").getPublicUrl(ruta).data.publicUrl;
}

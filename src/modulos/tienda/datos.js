// Lectura y escritura de la tienda en Supabase (tablas de base-de-datos/11).
import { supabase } from "../../compartido/lib/supabaseClient";

function revisar({ data, error }) {
  if (error) {
    if (/relation .* does not exist|Could not find the table/i.test(error.message)) {
      throw new Error("Faltan las tablas de la tienda. Corre base-de-datos/11_tienda.sql en Supabase → SQL Editor.");
    }
    throw new Error(error.message);
  }
  return data;
}
const sb = () => {
  if (!supabase) throw new Error("Supabase no está configurado");
  return supabase;
};

export const cargarProductos = async () => revisar(await sb().from("tienda_productos").select("*").order("orden"));

export async function guardarProducto(p, quien) {
  const fila = { ...p, actualizado_at: new Date().toISOString(), actualizado_por: quien || null };
  if (!fila.id) delete fila.id;
  return revisar(await sb().from("tienda_productos").upsert(fila).select().single());
}
export const borrarProducto = async (id) => revisar(await sb().from("tienda_productos").delete().eq("id", id));

// Supabase entrega máximo 1.000 filas por consulta: se piden por tandas para que los totales queden completos
const TANDA = 1000;
export async function ventasDelRango(desde, hasta) {
  const todas = [];
  for (;;) {
    const filas = revisar(await sb().from("tienda_ventas").select("*").gte("fecha", desde).lt("fecha", hasta)
      .order("fecha", { ascending: false }).order("id").range(todas.length, todas.length + TANDA - 1));
    todas.push(...filas);
    if (filas.length < TANDA) return todas;
  }
}

export const guardarVenta = async (v) => revisar(await sb().from("tienda_ventas").insert(v).select().single());
export const actualizarVenta = async (id, cambios) => revisar(await sb().from("tienda_ventas").update(cambios).eq("id", id).select().single());
/** Ventas de cualquier día con algún producto sin precio. */
export const ventasSinPrecio = async () =>
  revisar(await sb().from("tienda_ventas").select("id, fecha").contains("items", JSON.stringify([{ precio: null }])).order("fecha"));
export const borrarVenta = async (id) => revisar(await sb().from("tienda_ventas").delete().eq("id", id));

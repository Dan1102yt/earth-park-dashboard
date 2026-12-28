/**
 * parametros.js — Precios y costos que viven en Supabase (tabla "parametros").
 *
 * Los archivos config.js, planesConfig.js y costosConfig.js quedan solo como valores POR DEFECTO.
 * Al iniciar, y cada vez que se guardan cambios en Precios → Reservas y costos, se aplican encima los valores de Supabase.
 * Se modifican esos mismos objetos (PLANES, CONFIG, COSTOS_PRODUCTOS) para que todo el código los lea igual que siempre.
 */
import { CONFIG } from "./config";
import { PLANES } from "./planesConfig";
import { COSTOS_PRODUCTOS } from "./costosConfig";
import { HABITACIONES } from "./habitacionesConfig";

const VIVOS = { config: CONFIG, planes: PLANES, costos_productos: COSTOS_PRODUCTOS, habitaciones: HABITACIONES };
const DEFECTOS = structuredClone(VIVOS);

export const CLAVES = Object.keys(VIVOS);
export const valorPorDefecto = (clave) => structuredClone(DEFECTOS[clave]);
export const valorActual = (clave) => structuredClone(VIVOS[clave]);

const esObjeto = (v) => v && typeof v === "object" && !Array.isArray(v);

export function mezclar(destino, origen) {
  for (const [k, v] of Object.entries(origen || {})) {
    if (esObjeto(v)) {
      if (!esObjeto(destino[k])) destino[k] = {};
      mezclar(destino[k], v);
    } else {
      destino[k] = v;
    }
  }
  return destino;
}

function restaurar(vivo, base) {
  for (const k of Object.keys(vivo)) delete vivo[k];
  for (const [k, v] of Object.entries(structuredClone(base))) vivo[k] = v;
}

/** Margen de un producto: (venta − costo) / venta */
export const margenDe = (venta, costo) => (venta > 0 ? Math.round(((venta - costo) / venta) * 100) / 100 : 0);

/** filas: [{ clave, valor }] de la tabla parametros. Primero vuelve a los valores por defecto y luego aplica los de Supabase. */
export function aplicarParametros(filas = []) {
  for (const clave of CLAVES) restaurar(VIVOS[clave], DEFECTOS[clave]);
  for (const f of filas) {
    if (!VIVOS[f.clave]) continue;
    mezclar(VIVOS[f.clave], f.valor);
    // El margen de un producto cambiado se recalcula desde su venta y su costo
    if (f.clave === "costos_productos") {
      for (const [cat, productos] of Object.entries(f.valor || {})) {
        for (const id of Object.keys(productos || {})) {
          const p = COSTOS_PRODUCTOS[cat]?.[id];
          if (p) p.margen = margenDe(p.venta, p.costo);
        }
      }
    }
  }
}

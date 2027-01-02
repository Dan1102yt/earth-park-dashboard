// Cuánto vendió, cuánto costó y qué margen dejó cada área en una reserva. Funciones puras (pruebas en tests/margenPorArea.test.js).
import { personasQuePagan, valorLinea, CODIGO_GUIA, CODIGO_PLAN_PDF } from "../comercial/calculo";
import { HABITACIONES, precioNoche } from "../../configuracion/habitacionesConfig";

export const AREAS = [
  { id: "gastronomia", nombre: "Gastronomía" },
  { id: "hospedaje", nombre: "Hospedaje" },
  { id: "experiencias", nombre: "Experiencias y guía" },
  { id: "transporte", nombre: "Transporte" },
  { id: "general", nombre: "General" }, // gastos de toda la reserva que no son de un área
];

/** Categorías de egreso agrupadas por área (para el formulario). */
export const CATEGORIAS_POR_AREA = {
  gastronomia: ["cocina", "desayuno", "cena", "bebida"],
  hospedaje: ["alojamiento"],
  experiencias: ["evento", "guía"],
  transporte: ["transporte"],
  general: ["mantenimiento", "insumos", "otro"],
};
export const CATEGORIAS_EGRESO = Object.values(CATEGORIAS_POR_AREA).flat();

const n = (v) => Math.max(0, Math.round(Number(v) || 0));
const limpio = (t = "") => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const COMIDA = /desayun|almuerzo|\bcenas?\b|refrigerio|postre|comida|sancocho|hamburguesa|asado|bebida|caldero|gastronom/;
const DORMIR = /hosped|aloja|habitaci|hotel|glamping|camping|acomodaci/;
const PASEO = /lancha|kayak/; // el paseo es una experiencia, no un traslado
const TRASLADO = /transporte|traslado/;

/** Área de una actividad de la cotización o de una línea de negocio, por su nombre. */
export function areaDeActividad(nombre) {
  const t = limpio(nombre);
  if (DORMIR.test(t)) return "hospedaje"; // "Habitación…, desayuno incluido" es hospedaje
  if (COMIDA.test(t)) return "gastronomia";
  if (TRASLADO.test(t) && !PASEO.test(t)) return "transporte";
  return "experiencias";
}

/** Área de un egreso: manda su categoría. */
export function areaDeEgreso(e) {
  const cat = limpio(e.categoria);
  if (cat === "transporte") return PASEO.test(limpio(e.item)) ? "experiencias" : "transporte";
  // "evento" es la categoría que reciben las actividades que no se reconocieron: se mira el nombre
  if (cat === "evento") return areaDeActividad(e.item);
  const area = Object.keys(CATEGORIAS_POR_AREA).find((a) => CATEGORIAS_POR_AREA[a].some((c) => limpio(c) === cat));
  if (area) return area;
  if (/gastronom/.test(cat)) return "gastronomia";
  if (/hotel/.test(cat)) return "hospedaje";
  if (/agencia|entradas|artesan/.test(cat)) return "experiencias";
  return "general";
}

/** Egreso calculado con la cotización que nadie ha ajustado con lo pagado. */
export const esEstimado = (e) => !!e.auto && !e.editado;

/** Reparte `total` según los pesos, en pesos enteros y sin perder ni uno. */
export function repartir(total, pesos) {
  const suma = Object.values(pesos).reduce((s, v) => s + v, 0);
  if (!suma) return {};
  const out = Object.fromEntries(Object.entries(pesos).map(([a, v]) => [a, Math.round((total * v) / suma)]));
  const mayor = Object.keys(out).sort((a, b) => out[b] - out[a])[0];
  out[mayor] += total - Object.values(out).reduce((s, v) => s + v, 0);
  return out;
}

const sumar = (obj, area, v) => { if (v > 0) obj[area] = (obj[area] || 0) + v; };

/** Una noche de habitación incluye el desayuno: esa parte es venta de gastronomía. */
function sumarHabitacion(pesos, valor, pagan, noches, cfg) {
  const desayuno = Math.min(valor, n(cfg.adicional?.desayuno) * n(pagan) * noches);
  sumar(pesos, "gastronomia", desayuno);
  sumar(pesos, "hospedaje", valor - desayuno);
}

/**
 * Venta de cada área. Siempre suma el total de la reserva.
 * modo: "manual" (lo escribió el usuario) · "cotizacion" (precio de cada actividad) ·
 *       "estimado" (el PDF trae un solo valor: se reparte con los precios del catálogo) · "sin_datos"
 * @returns {{ porArea: object, modo: string, sinPrecio: string[] }}
 */
export function ventasPorArea({ reserva, total, cot = null, catalogo = [], cfg = HABITACIONES, desglose = null }) {
  const manual = reserva.ingresos_area;
  if (manual && Object.values(manual).some((v) => n(v) > 0)) return { porArea: repartir(total, limpiarAreas(manual)), modo: "manual", sinPrecio: [] };

  if (reserva.es_historico && reserva.productos?.length) {
    const pesos = {};
    reserva.productos.forEach((p) => sumar(pesos, areaDeActividad(p.linea_negocio || p.nombre), n(p.subtotal)));
    const porArea = repartir(total, pesos);
    return { porArea, modo: Object.keys(porArea).length ? "cotizacion" : "sin_datos", sinPrecio: [] };
  }

  if (!cot) {
    // Reservas antiguas sin cotización: solo si el plan separaba comida y hospedaje
    const pesos = {};
    if (desglose?.alimentacion || desglose?.alojamiento) {
      sumar(pesos, "gastronomia", n(desglose.alimentacion));
      sumar(pesos, "hospedaje", n(desglose.alojamiento));
      sumar(pesos, "experiencias", n(desglose.experiencias) + n(desglose.guia));
    }
    const porArea = repartir(total, pesos);
    return { porArea, modo: Object.keys(porArea).length ? "cotizacion" : "sin_datos", sinPrecio: [] };
  }

  const porCodigo = Object.fromEntries(catalogo.map((c) => [c.codigo, c]));
  const guia = porCodigo[CODIGO_GUIA];
  const pagan = personasQuePagan(cot);
  const items = cot.items || [];
  const cerrado = items.filter((i) => i.codigo === CODIGO_PLAN_PDF).reduce((s, i) => s + valorLinea(i, pagan), 0);
  const factor = 1 - Math.min(1, Math.max(0, Number(cot.descuento) || 0));
  const directos = {};  // líneas con precio propio
  const pesos = {};     // líneas que están dentro del valor cerrado del PDF
  const sinPrecio = [];

  for (const it of items) {
    if (it.codigo === CODIGO_PLAN_PDF) continue;
    const valor = valorLinea(it, pagan);
    if (it.unidad === "habitacion_noche") {
      if (valor) sumarHabitacion(directos, valor * factor, it.pagan, Math.max(1, n(it.noches)), cfg);
      continue;
    }
    const area = it.codigo === CODIGO_GUIA ? "experiencias" : areaDeActividad(it.actividad);
    if (valor) { sumar(directos, area, valor * factor); continue; }
    const c = porCodigo[it.codigo];
    const referencia = c ? valorLinea(c, pagan) : 0;
    if (referencia && cerrado) sumar(pesos, area, referencia);
    else if (!referencia && it.costo !== 0 && it.codigo !== "CEL") sinPrecio.push(it.actividad);
  }
  if (cot.incluir_guia && guia) sumar(directos, "experiencias", n(guia.precio) * n(cot.dias_guia));

  if (cerrado) {
    // El hospedaje va dentro del valor del PDF: se pesa con la tarifa de las habitaciones asignadas
    const noches = n(reserva.noches);
    if (noches && !pesos.hospedaje && !directos.hospedaje) {
      for (const h of reserva.habitaciones || []) {
        const { precio, error } = precioNoche(h, cfg);
        // El desayuno ya está en el itinerario: aquí solo cuenta dormir
        if (precio && (!error || n(h.pagan))) sumar(pesos, "hospedaje", Math.max(0, precio - n(cfg.adicional?.desayuno) * n(h.pagan)) * noches);
      }
    }
    Object.entries(repartir(Math.round(cerrado * factor), pesos)).forEach(([a, v]) => sumar(directos, a, v));
    if (!Object.keys(pesos).length) return { porArea: {}, modo: "sin_datos", sinPrecio };
  }
  const porArea = repartir(total, directos);
  return { porArea, modo: !Object.keys(porArea).length ? "sin_datos" : cerrado ? "estimado" : "cotizacion", sinPrecio };
}

export const limpiarAreas = (obj = {}) =>
  Object.fromEntries(AREAS.map((a) => [a.id, n(obj[a.id])]).filter(([, v]) => v > 0));

/**
 * Comparación de las áreas de una reserva.
 * Un área con venta y sin egresos no compite: su margen sería 100 % solo porque faltan datos.
 * @returns {{ filas, total, mayorGanancia, mayorMargen, faltan, comidaDoble }}
 */
export function compararAreas(ventas, egresos = []) {
  const filas = AREAS.map(({ id, nombre }) => {
    const suyos = egresos.filter((e) => areaDeEgreso(e) === id && n(e.valor_cop) > 0);
    const venta = ventas[id] || 0;
    const costo = suyos.reduce((s, e) => s + n(e.valor_cop), 0);
    const estimado = suyos.filter(esEstimado).reduce((s, e) => s + n(e.valor_cop), 0);
    return { id, nombre, venta, costo, estimado, ganancia: venta - costo, margen: venta ? (venta - costo) / venta : null, sinEgresos: venta > 0 && !suyos.length };
  }).filter((f) => f.venta || f.costo);
  const comparables = filas.filter((f) => f.venta > 0 && !f.sinEgresos);
  const mejor = (clave) => (comparables.length > 1 ? comparables.reduce((a, b) => (b[clave] > a[clave] ? b : a)).id : null);
  const venta = filas.reduce((s, f) => s + f.venta, 0);
  const costo = filas.reduce((s, f) => s + f.costo, 0);
  return {
    filas,
    total: { venta, costo, ganancia: venta - costo, margen: venta ? (venta - costo) / venta : null },
    mayorGanancia: mejor("ganancia"),
    mayorMargen: mejor("margen"),
    faltan: filas.filter((f) => f.sinEgresos).map((f) => f.nombre),
    comidaDoble: comidaDoble(egresos),
  };
}

/** Comidas que siguen con el costo calculado aunque ya hay compras reales: pueden estar sumando dos veces. */
export function comidaDoble(egresos = []) {
  const comida = egresos.filter((e) => areaDeEgreso(e) === "gastronomia" && n(e.valor_cop) > 0);
  return comida.some((e) => !e.auto) ? comida.filter(esEstimado) : [];
}

/**
 * "Ya está en las compras": el costo calculado queda en $0 (no se borra, para que "Recalcular" no lo cree otra vez)
 * y guarda el valor para poder deshacerlo.
 */
export const cubrirConCompras = (e) => ({ ...e, valor_cop: 0, valor_calculado: n(e.valor_cop), cubierto: true, editado: true });
export const descubrir = ({ valor_calculado, cubierto, ...e }) => ({ ...e, valor_cop: n(valor_calculado), editado: false });

/** Parte de un recibo que es de la reserva (el resto es de la casa, del hotel o de otra reserva). */
export const parteDelRecibo = (total, pct) => Math.round(n(total) * Math.min(100, Math.max(0, Number(pct) || 0)) / 100);

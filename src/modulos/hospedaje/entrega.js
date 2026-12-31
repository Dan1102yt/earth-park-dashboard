// Lista de entrega de cada habitación (check in y check out). Funciones puras, sin React ni Supabase.
// Reemplaza la hoja impresa: se guarda dentro de la reserva, en datos.entregas = { [habitacion]: entrega }.
//   entrega = { items: { [id]: { cantidad, entregado, salida, novedad } }, otros: [{ id, nombre }], checkin, checkout }
//   salida: "recibido" | "falta" | null · checkin / checkout: { fecha, por } cuando se cierran
import { HABITACIONES } from "../../configuracion/habitacionesConfig";

const camasDe = (h) => ({ dobles: h?.camas_dobles || 0, sencillas: h?.camas_sencillas || 0 });
const porCama = (h) => camasDe(h).dobles + camasDe(h).sencillas;
const porAlmohada = (h) => camasDe(h).dobles * 2 + camasDe(h).sencillas;
const porPersona = (_h, personas) => personas;

// `sugerida`: cantidad que se propone según las camas de la habitación o las personas. Sin ella, se escribe a mano.
export const GRUPOS_ENTREGA = [
  { id: "cama", nombre: "Cama", items: [
    { id: "sabana_ajustable", nombre: "Sábana ajustable", sugerida: porCama },
    { id: "sabana_encima", nombre: "Sábana de encima", sugerida: porCama },
    { id: "fundas", nombre: "Fundas de almohada", sugerida: porAlmohada },
    { id: "almohadas", nombre: "Almohadas", sugerida: porAlmohada },
    { id: "cobijas", nombre: "Cobijas", sugerida: porCama },
    { id: "cubrelecho", nombre: "Cubrelecho", sugerida: porCama },
    { id: "manta_pie", nombre: "Manta de pie de cama" },
    { id: "cojines", nombre: "Cojines decorativos" },
  ] },
  { id: "bano", nombre: "Baño", items: [
    { id: "toalla_cuerpo", nombre: "Toallas de cuerpo", sugerida: porPersona },
    { id: "toalla_manos", nombre: "Toallas de manos" },
    { id: "tapete_bano", nombre: "Tapete de baño" },
    { id: "batas", nombre: "Batas" },
  ] },
  { id: "habitacion", nombre: "Habitación", items: [
    { id: "llaves", nombre: "Llaves" },
    { id: "lamparas", nombre: "Lámparas de mesa" },
    { id: "pocillos", nombre: "Pocillos con plato" },
    { id: "vasos", nombre: "Vasos" },
    { id: "ganchos", nombre: "Ganchos de ropa" },
    { id: "papelera", nombre: "Papelera" },
    { id: "juegos", nombre: "Juegos de mesa" },
    { id: "tarjeta", nombre: "Tarjeta informativa de la habitación" },
  ] },
  { id: "consumo", nombre: "Se consumen (no se reciben al salir)", consumible: true, items: [
    { id: "jabon", nombre: "Jabón" },
    { id: "papel", nombre: "Papel higiénico" },
  ] },
];

export const personasEn = (asignada) => (Number(asignada?.pagan) || 0) + (Number(asignada?.menores5) || 0);

export const entregaDe = (reserva, habitacion) => reserva?.entregas?.[habitacion] || {};

/** Grupos con sus ítems y lo marcado: es lo que se dibuja en la lista. */
export function listaEntrega(reserva, habitacion, cfg = HABITACIONES) {
  const e = entregaDe(reserva, habitacion);
  const h = cfg.habitaciones?.[habitacion];
  const personas = personasEn((reserva?.habitaciones || []).find((x) => x.id === habitacion));
  const fila = (it, consumible) => {
    const m = e.items?.[it.id] || {};
    return {
      id: it.id, nombre: it.nombre, consumible, propio: !!it.propio,
      cantidad: m.cantidad !== undefined ? m.cantidad : it.sugerida?.(h, personas) || null,
      entregado: !!m.entregado, salida: m.salida || null, novedad: m.novedad || "",
    };
  };
  const grupos = GRUPOS_ENTREGA.map((g) => ({ id: g.id, nombre: g.nombre, items: g.items.map((i) => fila(i, !!g.consumible)) }));
  const otros = (e.otros || []).map((o) => fila({ ...o, propio: true }, false));
  return otros.length ? [...grupos, { id: "otros", nombre: "Otros", items: otros }] : grupos;
}

const conEntrega = (reserva, habitacion, cambio) => ({
  ...reserva, entregas: { ...reserva.entregas, [habitacion]: { ...entregaDe(reserva, habitacion), ...cambio } },
});

/** La reserva con cambios en un ítem. La cantidad que se veía queda guardada, aunque fuera la sugerida. */
export function marcarItem(reserva, habitacion, id, cambio) {
  const visto = listaEntrega(reserva, habitacion).flatMap((g) => g.items).find((i) => i.id === id);
  const items = entregaDe(reserva, habitacion).items || {};
  const nuevo = { cantidad: visto?.cantidad ?? null, ...items[id], ...cambio };
  // lo que no se entregó no se puede recibir ni faltar al salir
  if (cambio.entregado === false) nuevo.salida = null;
  return conEntrega(reserva, habitacion, { items: { ...items, [id]: nuevo } });
}

/** Marca de una vez todo lo que falte: "entregado" (check in) o "recibido" (check out, solo lo entregado y sin marcar). */
export function marcarTodo(reserva, habitacion, momento) {
  let r = reserva;
  for (const i of listaEntrega(reserva, habitacion).flatMap((g) => g.items)) {
    if (momento === "checkin" && !i.entregado) r = marcarItem(r, habitacion, i.id, { entregado: true });
    if (momento === "checkout" && i.entregado && !i.consumible && !i.salida) r = marcarItem(r, habitacion, i.id, { salida: "recibido" });
  }
  return r;
}

export function agregarItem(reserva, habitacion, nombre) {
  const limpio = String(nombre || "").trim();
  if (!limpio) return reserva;
  const otros = entregaDe(reserva, habitacion).otros || [];
  const siguiente = 1 + Math.max(0, ...otros.map((o) => Number(o.id.replace("otro_", "")) || 0));
  return conEntrega(reserva, habitacion, { otros: [...otros, { id: `otro_${siguiente}`, nombre: limpio }] });
}

export function quitarItem(reserva, habitacion, id) {
  const e = entregaDe(reserva, habitacion);
  const items = { ...e.items };
  delete items[id];
  return conEntrega(reserva, habitacion, { otros: (e.otros || []).filter((o) => o.id !== id), items });
}

/** Cierra (o reabre) el check in o el check out de una habitación, con fecha y quién lo hizo. */
export const cerrarMomento = (reserva, habitacion, momento, por, fecha = new Date().toISOString()) =>
  conEntrega(reserva, habitacion, { [momento]: { fecha, por: por || null } });
export const reabrirMomento = (reserva, habitacion, momento) => conEntrega(reserva, habitacion, { [momento]: null });

/** Resumen de una habitación: cuántos ítems se entregaron, cuántos faltan por revisar al salir y qué falta. */
export function resumenEntrega(reserva, habitacion) {
  const items = listaEntrega(reserva, habitacion).flatMap((g) => g.items);
  const entregados = items.filter((i) => i.entregado);
  const porRecibir = entregados.filter((i) => !i.consumible);
  const e = entregaDe(reserva, habitacion);
  return {
    total: items.length,
    entregados: entregados.length,
    porRecibir: porRecibir.length,
    revisados: porRecibir.filter((i) => i.salida).length,
    faltantes: porRecibir.filter((i) => i.salida === "falta"),
    novedades: items.filter((i) => i.novedad),
    checkin: e.checkin || null,
    checkout: e.checkout || null,
    estado: e.checkout ? "Entregada y recibida" : e.checkin ? "Check in hecho" : entregados.length ? "Check in en curso" : "Sin entregar",
  };
}

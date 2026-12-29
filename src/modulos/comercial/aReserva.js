// Convierte una cotización reservada en una reserva del dashboard (módulo Reservas).
// Funciones puras: no tocan React ni Supabase, para poder probarlas.
// Toda reserva nace de una cotización (la importación de CSV y de Google Sheets sigue aparte).

// id del plan en Precios → clave que usan las reservas (planesConfig)
const CLAVE_PLAN = { pasadia: "visita", vive_earth_park: "vive_earth_park", "2d1n": "2D1N", "3d2n": "3D2N", noche_desayuno: "noche_desayuno" };

export const claveDePlan = (plan) => {
  if (!plan) return "visita";
  if (CLAVE_PLAN[plan.id]) return CLAVE_PLAN[plan.id];
  if (plan.noches >= 2) return "3D2N";
  if (plan.noches === 1) return "2D1N";
  return "visita";
};

/** Noches de la estadía: en Noche con desayuno las elige el asesor; en los demás planes, las del plan. */
export const nochesDeCotizacion = (cot, plan) =>
  claveDePlan(plan) === "noche_desayuno" ? Math.max(1, Number(cot.noches) || plan?.noches || 1) : Number(plan?.noches) || 0;

/** Identificador estable: una cotización genera una sola reserva aunque se pase varias veces. */
export const idReservaDeCotizacion = (cot) => `COT${cot.numero}_${String(cot.llegada || "").replace(/-/g, "")}`;

export const esReservaDeCotizacion = (reserva, cot) => reserva.cotizacion_id === cot.id || reserva.reserva_id === idReservaDeCotizacion(cot);

function sumarDias(iso, dias) {
  const f = new Date(`${iso}T12:00:00`);
  f.setDate(f.getDate() + dias);
  return f.toISOString().split("T")[0];
}

const ent = (v) => Math.max(0, Math.round(Number(v) || 0));

/** Estado del pago según lo recibido. */
export const estadoDePago = (anticipo, total) => (total > 0 && anticipo >= total ? "pagado" : anticipo > 0 ? "anticipo" : "pendiente");

/**
 * Cambios hechos con "Editar" en el detalle de la reserva (anticipo, cuenta, cenas, habitaciones, notas, teléfono, canal).
 * Recalcula saldo y estado con el total de la reserva. Las reservas históricas conservan sus montos.
 */
export function editarReserva(reserva, cambios, total) {
  const r = { ...reserva, ...cambios, actualizado_at: new Date().toISOString() };
  if (Array.isArray(r.habitaciones)) r.habitaciones = habitacionesDe(r);
  if (!reserva.es_historico && total != null) {
    const anticipo = Math.min(Math.round(total), ent(r.anticipo_cop));
    r.anticipo_cop = anticipo;
    r.saldo_cop = Math.round(total) - anticipo;
    r.estado_pago = estadoDePago(anticipo, total);
  }
  return r;
}

/** Habitaciones asignadas, limpias para guardar en la reserva. */
export const habitacionesDe = (cot) => (Array.isArray(cot.habitaciones) ? cot.habitaciones : [])
  .filter((h) => h?.id).map((h) => ({ id: h.id, pagan: ent(h.pagan), menores5: ent(h.menores5) }));

/** Lo que la reserva toma de la cotización (y se actualiza si la cotización cambia). */
function datosDeCotizacion(cot, plan) {
  const t = cot.totales || {};
  const total = Math.round(t.total || 0);
  const pagan = t.pagan ?? (cot.adultos || 0) + (cot.ninos5 || 0);
  const totalPersonas = (cot.adultos || 0) + (cot.ninos5 || 0) + (cot.menores5 || 0);
  const noches = nochesDeCotizacion(cot, plan);
  return {
    cotizacion_id: cot.id,
    cotizacion_numero: cot.numero,
    cliente: (cot.cliente?.nombre || "").trim() || "Cliente",
    cliente_telefono: (cot.cliente?.telefono || "").trim() || null,
    fecha_inicio: cot.llegada,
    fecha_fin: sumarDias(cot.llegada, noches),
    plan: claveDePlan(plan),
    noches,
    habitaciones: habitacionesDe(cot),
    total_personas: Math.max(1, totalPersonas),
    personas_alimentacion: Math.max(1, pagan),
    personas_alojamiento: noches > 0 ? Math.max(1, pagan) : 0,
    n_desayuno: Math.max(1, totalPersonas),
    // El valor y el costo vienen de la cotización (precio del momento), no del plan genérico
    precio_total_manual: total,
    costo_operativo_estimado: Math.round(t.costo || 0),
    // De dónde vino la venta (para medir el costo por reserva de cada pieza y campaña)
    canal: cot.canal || null,
    pieza_codigo: cot.pieza_codigo || null,
    campana: cot.campana || null,
  };
}

/**
 * Reserva nueva a partir de la cotización.
 * @param extra datos que se piden al marcar "Reservó": { anticipo_cop, cuenta_pago, n_hamburguesa, n_pechuga, notas }
 */
export function reservaDesdeCotizacion(cot, plan, extra = {}) {
  if (!cot?.llegada) throw new Error("La cotización no tiene fecha de llegada; ponla para pasarla a Reservas.");
  const base = datosDeCotizacion(cot, plan);
  const total = base.precio_total_manual;
  const anticipoSugerido = Math.min(total, Math.round(cot.totales?.anticipo || total / 2));
  const anticipo = extra.anticipo_cop == null || extra.anticipo_cop === "" ? anticipoSugerido : Math.min(total, ent(extra.anticipo_cop));
  return {
    reserva_id: idReservaDeCotizacion(cot),
    ...base,
    n_hamburguesa: ent(extra.n_hamburguesa),
    n_pechuga: ent(extra.n_pechuga),
    estado_pago: estadoDePago(anticipo, total),
    anticipo_cop: anticipo,
    saldo_cop: total - anticipo,
    cuenta_pago: extra.cuenta_pago || "",
    notas: extra.notas ?? `Desde cotización N° ${cot.numero}`,
    created_at: new Date().toISOString(),
  };
}

/**
 * La misma reserva con los datos nuevos de la cotización. Conserva el id, los pagos (anticipo, cuenta, estado),
 * las cenas, las notas y la postvisita. Los egresos viven aparte (por reserva_id) y no se tocan.
 */
export function actualizarReservaDesdeCotizacion(reserva, cot, plan) {
  const base = datosDeCotizacion(cot, plan);
  const anticipo = ent(reserva.anticipo_cop);
  const total = base.precio_total_manual;
  return {
    ...reserva,
    ...base,
    reserva_id: reserva.reserva_id,
    anticipo_cop: anticipo,
    saldo_cop: Math.max(0, total - anticipo),
    estado_pago: reserva.estado_pago === "pagado" && anticipo < total ? "anticipo" : reserva.estado_pago,
    // si la cotización no trae habitaciones, se conservan las que ya se asignaron en Hospedaje
    habitaciones: base.habitaciones.length ? base.habitaciones : reserva.habitaciones || [],
    actualizado_at: new Date().toISOString(),
  };
}

const CAMPOS_COMPARAR = [
  ["cliente", "Cliente"], ["fecha_inicio", "Llegada"], ["fecha_fin", "Salida"], ["plan", "Plan"], ["noches", "Noches"],
  ["total_personas", "Personas"], ["precio_total_manual", "Total"], ["costo_operativo_estimado", "Costo estimado"], ["saldo_cop", "Saldo"],
];
const textoHab = (hs = []) => hs.map((h) => `${h.id} (${h.pagan + h.menores5})`).join(", ") || "—";

/** Qué cambia en la reserva: [{ campo, antes, despues }]. Vacío si nada cambia. */
export function diferenciasReserva(antes, despues) {
  const out = [];
  for (const [k, nombre] of CAMPOS_COMPARAR) {
    // las reservas antiguas no guardaban las noches: no es un cambio
    if (k === "noches" && antes[k] == null) continue;
    if ((antes[k] ?? null) !== (despues[k] ?? null)) out.push({ campo: nombre, clave: k, antes: antes[k] ?? "—", despues: despues[k] ?? "—" });
  }
  const ha = textoHab(antes.habitaciones);
  const hd = textoHab(despues.habitaciones);
  if (ha !== hd) out.push({ campo: "Habitaciones", clave: "habitaciones", antes: ha, despues: hd });
  return out;
}

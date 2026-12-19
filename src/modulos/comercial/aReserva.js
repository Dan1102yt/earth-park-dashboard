// Convierte una cotización reservada en una reserva del dashboard (módulo Reservas).
// Función pura: no toca React ni Supabase, para poder probarla.
import { generarReservaId } from "../../compartido/utilidades/validarReserva";

// id del plan en Precios → clave que usan las reservas (planesConfig)
const CLAVE_PLAN = { pasadia: "visita", vive_earth_park: "vive_earth_park", "2d1n": "2D1N", "3d2n": "3D2N" };

export const claveDePlan = (plan) => {
  if (!plan) return "visita";
  if (CLAVE_PLAN[plan.id]) return CLAVE_PLAN[plan.id];
  if (plan.noches >= 2) return "3D2N";
  if (plan.noches === 1) return "2D1N";
  return "visita";
};

/** Identificador estable: una cotización genera una sola reserva aunque se pase varias veces. */
export const idReservaDeCotizacion = (cot) => `COT${cot.numero}_${String(cot.llegada || "").replace(/-/g, "")}`;

export const esReservaDeCotizacion = (reserva, cot) => reserva.cotizacion_id === cot.id || reserva.reserva_id === idReservaDeCotizacion(cot);

function sumarDias(iso, dias) {
  const f = new Date(`${iso}T12:00:00`);
  f.setDate(f.getDate() + dias);
  return f.toISOString().split("T")[0];
}

export function reservaDesdeCotizacion(cot, plan) {
  if (!cot?.llegada) throw new Error("La cotización no tiene fecha de llegada; ponla para pasarla a Reservas.");
  const t = cot.totales || {};
  const total = Math.round(t.total || 0);
  const pagan = t.pagan ?? (cot.adultos || 0) + (cot.ninos5 || 0);
  const totalPersonas = (cot.adultos || 0) + (cot.ninos5 || 0) + (cot.menores5 || 0);
  const noches = plan?.noches || 0;
  const anticipo = Math.min(total, Math.round(t.anticipo || total / 2));
  const nombre = (cot.cliente?.nombre || "").trim() || "Cliente";
  return {
    reserva_id: idReservaDeCotizacion(cot),
    cotizacion_id: cot.id,
    cotizacion_numero: cot.numero,
    cliente: nombre,
    fecha_inicio: cot.llegada,
    fecha_fin: sumarDias(cot.llegada, noches),
    plan: claveDePlan(plan),
    total_personas: Math.max(1, totalPersonas),
    personas_alimentacion: Math.max(1, pagan),
    personas_alojamiento: noches > 0 ? Math.max(1, pagan) : 0,
    n_hamburguesa: 0,
    n_pechuga: 0,
    n_desayuno: Math.max(1, totalPersonas),
    estado_pago: "anticipo",
    anticipo_cop: anticipo,
    saldo_cop: total - anticipo,
    cuenta_pago: "",
    // El valor y el costo vienen de la cotización (precio del momento), no del plan genérico
    precio_total_manual: total,
    costo_operativo_estimado: Math.round(t.costo || 0),
    // De dónde vino la venta (para medir el costo por reserva de cada pieza y campaña)
    canal: cot.canal || null,
    pieza_codigo: cot.pieza_codigo || null,
    campana: cot.campana || null,
    notas: `Desde cotización N° ${cot.numero}${cot.cliente?.telefono ? ` · Tel. ${cot.cliente.telefono}` : ""}`,
    created_at: new Date().toISOString(),
  };
}

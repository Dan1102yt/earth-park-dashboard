// Simulador de hospedaje: reparte un número de personas en las habitaciones activas (habitacionesConfig.js).
import { CONFIG } from "../../configuracion/config";
import { HABITACIONES, listaHabitaciones, capacidadTotal, repartir, precioNoche } from "../../configuracion/habitacionesConfig";

/**
 * @param totalPersonas personas a hospedar (todas pagan, salvo los menores de 5)
 * @param opciones { menores5, ocupadas: ids de habitaciones ya ocupadas esa noche, cfg }
 */
export function calcularHospedaje(totalPersonas, { menores5 = 0, ocupadas = [], cfg = HABITACIONES } = {}) {
  const total = Math.max(0, Math.round(Number(totalPersonas) || 0));
  const m = Math.min(total, Math.max(0, Math.round(Number(menores5) || 0)));
  const capacidad = capacidadTotal(cfg);
  const { asignadas, sinHabitacion } = repartir({ pagan: total - m, menores5: m }, cfg, ocupadas);
  const porId = Object.fromEntries(asignadas.map((a) => [a.id, a]));

  const habitaciones = listaHabitaciones(cfg, true).map((h) => {
    const a = porId[h.id];
    const ocupadas_h = a ? a.pagan + a.menores5 : 0;
    return {
      id: h.id,
      nombre: h.nombre,
      capacidad: h.capacidad,
      camas: h.camas,
      ocupada_por_otra: ocupadas.includes(h.id),
      ocupadas: ocupadas_h,
      pagan: a?.pagan || 0,
      menores5: a?.menores5 || 0,
      precio_noche: a ? precioNoche(a, cfg).precio : 0,
    };
  });

  const personas_externas = sinHabitacion;
  const personas_internas = total - personas_externas;
  const alerta_externos = personas_externas > 0
    ? {
        activa: true,
        cantidad: personas_externas,
        costo_referencia: personas_externas * CONFIG.precios.externo_noche,
        mensaje: `${personas_externas} persona${personas_externas > 1 ? "s" : ""} deben hospedarse externamente. Costo de referencia: $${(personas_externas * CONFIG.precios.externo_noche).toLocaleString("es-CO")}/noche.`,
      }
    : { activa: false };

  return {
    capacidad,
    personas_internas,
    personas_externas,
    habitaciones,
    asignadas,
    alerta_externos,
    // Lo que se cobraría por una noche con esta distribución (tarifa por habitación, con desayuno)
    ingreso_alojamiento: habitaciones.reduce((s, h) => s + h.precio_noche, 0),
  };
}

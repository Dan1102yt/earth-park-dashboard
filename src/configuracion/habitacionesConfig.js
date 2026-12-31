/**
 * habitacionesConfig.js — Fuente única de las habitaciones de Earth Park y de su tarifa.
 *
 * La tarifa es por habitación y por noche, con desayuno incluido. El precio base es por pareja
 * y cubre a las 2 primeras personas que pagan; cada persona adicional suma hospedaje + desayuno.
 * Una persona sola paga la tarifa de pareja. Los menores de 5 no pagan, pero ocupan cupo.
 *
 * Estos son los valores por defecto. En Precios → Habitaciones se cambian y se guardan en Supabase
 * (tabla parametros, clave "habitaciones"); al cargar, parametros.js los aplica encima de este objeto.
 * Los costos empiezan vacíos (null): la app muestra "falta el costo" hasta que alguien los escriba.
 */

export const HABITACIONES = {
  habitaciones: {
    mariposa:  { id: "mariposa",  nombre: "Mariposa",  precio_pareja: 210000, capacidad: 5, camas: "2 camas dobles + 1 sencilla", camas_dobles: 2, camas_sencillas: 1, admite_adicional: true,  activa: true, orden: 1, costo: null },
    esmeralda: { id: "esmeralda", nombre: "Esmeralda", precio_pareja: 210000, capacidad: 4, camas: "1 cama doble + 2 sencillas en el altillo", camas_dobles: 1, camas_sencillas: 2, admite_adicional: true,  activa: true, orden: 2, costo: null },
    colibri:   { id: "colibri",   nombre: "Colibrí",   precio_pareja: 180000, capacidad: 4, camas: "1 cama doble + 2 sencillas en el altillo", camas_dobles: 1, camas_sencillas: 2, admite_adicional: true,  activa: true, orden: 3, costo: null },
    orquidea:  { id: "orquidea",  nombre: "Orquídea",  precio_pareja: 180000, capacidad: 4, camas: "1 cama doble + 2 sencillas en el altillo", camas_dobles: 1, camas_sencillas: 2, admite_adicional: true,  activa: true, orden: 4, costo: null },
    ancestros: { id: "ancestros", nombre: "Ancestros", precio_pareja: 150000, capacidad: 2, camas: "1 cama doble", camas_dobles: 1, camas_sencillas: 0, admite_adicional: false, activa: true, orden: 5, costo: null },
  },
  // Persona adicional (de la tercera en adelante), por noche
  adicional: { hospedaje: 65000, desayuno: 25000, costo: null },
};

const n = (v) => Math.max(0, Math.round(Number(v) || 0));

/** Habitaciones ordenadas. Con `soloActivas`, deja fuera las que están apagadas en Precios. */
export function listaHabitaciones(cfg = HABITACIONES, soloActivas = false) {
  return Object.entries(cfg.habitaciones || {})
    .map(([id, h]) => ({ ...h, id }))
    .filter((h) => !soloActivas || h.activa !== false)
    .sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
}

export const nombreHabitacion = (id, cfg = HABITACIONES) => cfg.habitaciones?.[id]?.nombre || id;

/** Capacidad total: la suma de las habitaciones activas. */
export const capacidadTotal = (cfg = HABITACIONES) => listaHabitaciones(cfg, true).reduce((s, h) => s + n(h.capacidad), 0);

/** Precio de la persona adicional por noche (hospedaje + desayuno). */
export const precioAdicional = (cfg = HABITACIONES) => n(cfg.adicional?.hospedaje) + n(cfg.adicional?.desayuno);

/**
 * Precio de una noche en una habitación.
 * @returns {{ precio, costo, adicionales, cupos, error }} costo es null si falta algún costo.
 */
export function precioNoche({ id, pagan = 0, menores5 = 0 }, cfg = HABITACIONES) {
  const h = cfg.habitaciones?.[id];
  if (!h) return { precio: 0, costo: null, adicionales: 0, cupos: 0, error: "Esa habitación no existe" };
  const p = n(pagan);
  const cupos = p + n(menores5);
  const adicionales = Math.max(0, p - 2);
  let error = "";
  if (cupos > n(h.capacidad)) error = `${h.nombre} es para máximo ${n(h.capacidad)} personas (van ${cupos})`;
  else if (adicionales > 0 && h.admite_adicional === false) error = `${h.nombre} no admite persona adicional`;
  const precio = n(h.precio_pareja) + adicionales * precioAdicional(cfg);
  const faltaCosto = h.costo == null || (adicionales > 0 && cfg.adicional?.costo == null);
  const costo = faltaCosto ? null : n(h.costo) + adicionales * n(cfg.adicional?.costo);
  return { precio, costo, adicionales, cupos, error };
}

/** Línea de la cotización para una habitación: precio y costo del momento, unidad "habitacion_noche". */
export function lineaHabitacion({ id, pagan = 0, menores5 = 0 }, noches = 1, cfg = HABITACIONES) {
  const { precio, costo, adicionales } = precioNoche({ id, pagan, menores5 }, cfg);
  const personas = n(pagan) + n(menores5);
  return {
    dia: 1,
    codigo: `HAB-${id}`,
    actividad: `Habitación ${nombreHabitacion(id, cfg)} · ${personas} ${personas === 1 ? "persona" : "personas"}, desayuno incluido`,
    unidad: "habitacion_noche",
    habitacion: id,
    pagan: n(pagan),
    menores5: n(menores5),
    adicionales,
    noches: Math.max(1, n(noches)),
    precio,
    costo,
  };
}

/** Valor de las habitaciones: (tarifa pareja + adicionales × adicional) × noches, por habitación. */
export function totalHabitaciones(asignadas = [], noches = 1, cfg = HABITACIONES) {
  return asignadas.reduce((s, a) => s + precioNoche(a, cfg).precio * Math.max(1, n(noches)), 0);
}

/**
 * Reparte a las personas en las habitaciones libres.
 * Si todos caben en una sola, usa la más pequeña (y más barata) donde caben; si no, llena la más grande y sigue.
 * Pone primero una persona que paga en cada habitación, luego el resto de los que pagan y al final los menores de 5.
 * @returns {{ asignadas: [{id, pagan, menores5}], sinHabitacion: number }}
 */
export function repartir({ pagan = 0, menores5 = 0 }, cfg = HABITACIONES, ocupadas = []) {
  const libres = listaHabitaciones(cfg, true).filter((h) => !ocupadas.includes(h.id) && n(h.capacidad) > 0);
  let quedan = n(pagan) + n(menores5);
  const elegidas = [];
  while (quedan > 0 && libres.length) {
    const caben = libres.filter((h) => n(h.capacidad) >= quedan)
      .sort((a, b) => n(a.capacidad) - n(b.capacidad) || n(a.precio_pareja) - n(b.precio_pareja) || (a.orden ?? 99) - (b.orden ?? 99));
    const h = caben[0] || [...libres].sort((a, b) => n(b.capacidad) - n(a.capacidad) || (a.orden ?? 99) - (b.orden ?? 99))[0];
    const cupos = Math.min(quedan, n(h.capacidad));
    elegidas.push({ h, cupos });
    quedan -= cupos;
    libres.splice(libres.indexOf(h), 1);
  }
  const asignadas = elegidas.map(({ h }) => ({ id: h.id, pagan: 0, menores5: 0 }));
  let p = n(pagan);
  let m = n(menores5);
  // una persona que paga en cada habitación (si alcanzan)
  elegidas.forEach((e, i) => { if (p > 0) { asignadas[i].pagan = 1; p--; } });
  elegidas.forEach((e, i) => {
    let libre = e.cupos - asignadas[i].pagan;
    // en una habitación que no admite adicional, a lo sumo 2 pagan
    const tope = e.h.admite_adicional === false ? Math.max(0, 2 - asignadas[i].pagan) : libre;
    const masP = Math.min(p, libre, tope);
    asignadas[i].pagan += masP; p -= masP; libre -= masP;
    const masM = Math.min(m, libre);
    asignadas[i].menores5 += masM; m -= masM;
  });
  return { asignadas, sinHabitacion: p + m };
}

// ── Ocupación por fechas ──
const fecha = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
const iso = (f) => f.toISOString().slice(0, 10);

/** Noches de una estadía: desde la llegada (incluida) hasta la salida (sin incluir). */
export function nochesEntre(desde, hasta) {
  if (!desde || !hasta) return [];
  const out = [];
  for (let f = fecha(desde); f < fecha(hasta); f.setUTCDate(f.getUTCDate() + 1)) out.push(iso(f));
  return out;
}

export const sumarDias = (desde, dias) => {
  const f = fecha(desde);
  f.setUTCDate(f.getUTCDate() + n(dias));
  return iso(f);
};

/** Mapa { "2026-12-27": { mariposa: reserva, ... } } con las habitaciones asignadas en las reservas. */
export function ocupacionPorFecha(reservas = []) {
  const mapa = {};
  for (const r of reservas) {
    if (!Array.isArray(r.habitaciones) || !r.habitaciones.length) continue;
    for (const noche of nochesEntre(r.fecha_inicio, r.fecha_fin)) {
      mapa[noche] ||= {};
      for (const h of r.habitaciones) if (h?.id) mapa[noche][h.id] = r;
    }
  }
  return mapa;
}

/** Habitaciones que otra reserva ya ocupa alguna de esas noches. */
export function conflictosHabitaciones(asignadas = [], llegada, noches, reservas = [], excluirId = null) {
  if (!llegada || !n(noches)) return [];
  const otras = reservas.filter((r) => r.reserva_id !== excluirId);
  const mapa = ocupacionPorFecha(otras);
  const out = [];
  for (const a of asignadas) {
    for (const noche of nochesEntre(llegada, sumarDias(llegada, noches))) {
      const r = mapa[noche]?.[a.id];
      if (r) { out.push({ id: a.id, noche, reserva: r }); break; }
    }
  }
  return out;
}

/** Revisa una asignación: errores de capacidad y personas sin habitación. */
export function revisarAsignacion(asignadas = [], { pagan = 0, menores5 = 0 }, cfg = HABITACIONES) {
  const avisos = [];
  let p = 0; let m = 0;
  for (const a of asignadas) {
    const r = precioNoche(a, cfg);
    if (r.error) avisos.push(r.error);
    p += n(a.pagan); m += n(a.menores5);
  }
  const faltan = n(pagan) + n(menores5) - p - m;
  if (asignadas.length && faltan > 0) avisos.push(`${faltan} ${faltan === 1 ? "persona queda" : "personas quedan"} sin habitación`);
  if (faltan < 0) avisos.push(`Asignaste ${-faltan} ${faltan === -1 ? "persona más" : "personas más"} de las que vienen`);
  return avisos;
}

/** Resumen en texto de las habitaciones y su tarifa (para los prompts de los agentes). Lee siempre el valor vivo. */
export function textoHabitaciones(cfg = HABITACIONES) {
  const pesos = (v) => "$" + n(v).toLocaleString("es-CO").replace(/,/g, ".");
  const lineas = listaHabitaciones(cfg, true).map((h) =>
    `- ${h.nombre}: ${pesos(h.precio_pareja)} la noche por pareja, máximo ${n(h.capacidad)} personas (${h.camas})${h.admite_adicional === false ? ", no admite persona adicional" : ""}`);
  return [
    `Hospedaje: ${listaHabitaciones(cfg, true).length} habitaciones, capacidad total ${capacidadTotal(cfg)} personas. Tarifa por habitación y por noche, con desayuno.`,
    ...lineas,
    `Persona adicional (desde la tercera que paga): ${pesos(precioAdicional(cfg))} la noche (${pesos(cfg.adicional?.hospedaje)} hospedaje + ${pesos(cfg.adicional?.desayuno)} desayuno). Una persona sola paga la tarifa de pareja. Menores de 5 no pagan, pero ocupan cupo.`,
  ].join("\n");
}

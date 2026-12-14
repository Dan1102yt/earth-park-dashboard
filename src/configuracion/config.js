export const CONFIG = {
  precios: {
    experiencias:   212000,
    alimentacion:    90000,
    alojamiento:     90000,
    guia_2D1N:      120000,
    guia_3D2N:      120000,
    externo_noche:   60000,
  },

  costos_cena: {
    ranchera_130g:    7500,
    pan_hamburguesa:  2000,
    queso_250g:       6800,
    lechuga:          3000,
    pechuga:         18400,
    papa_kg:          3200,
  },

  costos_desayuno: {
    costilla_kg:     91800,
    papa_caldo_kg:    3200,
    arveja_g:        0.006,
    leche_paca6L:   31700,
    arepa_paquete:   6000,
    fruta_porcion:   1000,
    chocolate:       4000,
  },

  habitaciones: {
    mariposa: {
      camas_dobles:   2,
      camas_sencillas: 1,
      capacidad_max:  5,
    },
    ancestros: {
      camas_dobles:   1,
      camas_sencillas: 0,
      capacidad_max:  2,
    },
    capacidad_total_interna: 7,
  },

  // Referencias de la industria (hotelería y turismo de naturaleza): margen operativo cercano al 35–40 %.
  // Son un punto de partida; se editan en Precios → Reservas y costos y se afinan con los egresos reales de Earth Park.
  benchmarks: {
    costo_total_meta:    0.65, // costo total / ingresos: hasta aquí está en meta
    costo_total_alerta:  0.70, // por encima de esto, atención
    margen_minimo_pct:   0.35, // margen mínimo saludable (1 − costo meta)
    margen_alerta_pct:   0.30, // por debajo de esto, crítico
  },
};

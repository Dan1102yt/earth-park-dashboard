export const PLANES = {
  "2D1N": {
    nombre: "Conoce y descansa en Macanal",
    precio_por_persona: 543000,
    descripcion: "Escapada al corazón del Valle de Tenza",
    incluye: [
      { item: "Desayuno Earth Park", cantidad: 2, costo_unit: 7390 },
      { item: "Tour en lancha", cantidad: 1, costo_unit: 25000 },
      { item: "Entrada Earth Park", cantidad: 1, costo_unit: 15000 },
      { item: "Visita Mirador del Cielo", cantidad: 1, costo_unit: 0 },
      { item: "Visita Mirador Mano del Minero", cantidad: 1, costo_unit: 0 },
      { item: "Almuerzo local", cantidad: 1, costo_unit: 25000 },
      { item: "Visita Cascada La 70", cantidad: 1, costo_unit: 15000 },
      { item: "Alojamiento Earth Park", cantidad: 1, costo_unit: 10000 },
      { item: "Caminata Casa Campesina + refrigerio", cantidad: 1, costo_unit: 0 },
      { item: "Seguro turístico", cantidad: 1, costo_unit: 0 },
    ],
    notas: "Transporte y guía NO incluidos en precio base"
  },
  "3D2N": {
    nombre: "Tesoros del Valle de Tenza",
    precio_por_persona: 954000,
    descripcion: "Un viaje que trasciende lo turístico",
    incluye: [
      { item: "Desayuno Earth Park", cantidad: 3, costo_unit: 7390 },
      { item: "Almuerzo típico carne al caldero", cantidad: 3, costo_unit: 25000 },
      { item: "Cena Earth Park", cantidad: 2, costo_unit: 12450 },
      { item: "Refrigerio Frutos Tierrita", cantidad: 2, costo_unit: 6000 },
      { item: "Taller Cestería Sutatenza", cantidad: 1, costo_unit: 15500 },
      { item: "Taller Chicharrones y Molienda", cantidad: 1, costo_unit: 20000 },
      { item: "Paseo lancha entre montañas", cantidad: 1, costo_unit: 25000 },
      { item: "Recorrido 4 miradores", cantidad: 1, costo_unit: 0 },
      { item: "Visita casa campesina y aprisco", cantidad: 1, costo_unit: 0 },
      { item: "Alojamiento 2 noches Earth Park", cantidad: 2, costo_unit: 10000 },
      { item: "Helado local", cantidad: 1, costo_unit: 0 },
      { item: "Recorrido pueblos Sutatenza/Somondoco", cantidad: 1, costo_unit: 0 },
      { item: "Seguro turístico", cantidad: 1, costo_unit: 0 },
    ],
    notas: "Transporte y guía NO incluidos en precio base"
  },
  "visita": {
    nombre: "Pasadía Earth Park",
    precio_por_persona: 233000,
    precio_nino: 0, // menores de 5 años gratis
    descripcion: "Conoce el Hollywood Boyacense — navega el embalse La Esmeralda, miradores emblemáticos y gastronomía típica local. Todo en un día.",
    noches: 0,
    dias: 1,
    incluye: [
      { item: "1 desayuno", cantidad: 1, costo_unit: 0 },
      { item: "1 almuerzo", cantidad: 1, costo_unit: 0 },
      { item: "1 refrigerio", cantidad: 1, costo_unit: 0 },
      { item: "Degustación de postres", cantidad: 1, costo_unit: 0 },
      { item: "Paseo en lancha entre montañas y cascadas", cantidad: 1, costo_unit: 0 },
      { item: "Mirador del Cielo", cantidad: 1, costo_unit: 0 },
      { item: "Mirador La Mano del Minero", cantidad: 1, costo_unit: 0 },
      { item: "Experiencia de minería a cielo abierto", cantidad: 1, costo_unit: 0 },
      { item: "Experiencia Earth Park", cantidad: 1, costo_unit: 0 },
      { item: "Seguro médico", cantidad: 1, costo_unit: 0 },
    ],
    // Costo operativo por persona (estimado; ajustar con el real)
    costo_operativo: 60000,
    notas: "No incluye transporte ni guía"
  },
  "vive_earth_park": {
    nombre: "Vive Earth Park",
    precio_por_persona: 60000,
    precio_nino: 0, // menores de 5 años gratis
    descripcion: "Acceso exclusivo al parque con experiencia sensorial única que te conecta con la naturaleza",
    noches: 1,
    dias: 2,
    incluye: [
      { item: "1 refrigerio", cantidad: 1, costo_unit: 0 },
      { item: "Entrada al parque Earth Park", cantidad: 1, costo_unit: 0 },
      { item: "Experiencia sensorial con guía", cantidad: 1, costo_unit: 0 },
      { item: "Seguro turístico", cantidad: 1, costo_unit: 0 },
      { item: "Souvenir", cantidad: 1, costo_unit: 0 },
    ],
    // Costo operativo por persona (estimado ~25% del precio; ajustar con el real)
    costo_operativo: 15000,
    paga_guia: true,
    notas: "Menores de 5 años no pagan. No incluye transporte"
  },
  // Hospedaje solo (sin actividades). Se cobra por habitación y por noche (habitacionesConfig.js);
  // la reserva guarda el total de la cotización en precio_total_manual.
  "noche_desayuno": {
    nombre: "Noche con desayuno",
    por_habitacion: true,
    precio_por_persona: 0,
    descripcion: "Hospedaje en Earth Park con desayuno incluido",
    noches: 1,
    dias: 2,
    incluye: [],
    costo_operativo: 0,
    notas: "Tarifa por habitación y por noche. Llegada desde las 3 p. m., salida hasta la 1 p. m."
  }
};

// Función que calcula costo operativo total de una reserva
export function calcularCostoOperativoPlan(plan, totalPersonas) {
  const planConfig = PLANES[plan];
  if (!planConfig) return 0;
  // Si el plan trae un costo operativo por persona fijo, se usa ese
  if (typeof planConfig.costo_operativo === "number") {
    return planConfig.costo_operativo * totalPersonas;
  }
  return planConfig.incluye.reduce((total, item) => {
    return total + (item.costo_unit * item.cantidad * totalPersonas);
  }, 0);
}

// Función que retorna precio de venta total de una reserva
export function calcularIngresoEsperado(plan, totalPersonas) {
  const planConfig = PLANES[plan];
  if (!planConfig) return 0;
  return planConfig.precio_por_persona * totalPersonas;
}

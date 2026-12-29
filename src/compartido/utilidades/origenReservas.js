// De dónde viene cada reserva: código de pieza (EP-xxx), canal y campaña.
// Funciones puras (sin React ni Supabase) para medir el costo por reserva de cada video y cada campaña de pauta.

/** Canales de venta de una cotización (columna cotizaciones.canal). */
export const CANALES_VENTA = [
  { id: "ig_organico", nombre: "Instagram orgánico" },
  { id: "pauta_meta", nombre: "Pauta en Meta" },
  { id: "tiktok", nombre: "TikTok" },
  { id: "facebook", nombre: "Facebook" },
  { id: "google", nombre: "Google" },
  { id: "referido", nombre: "Referido" },
  { id: "voz_a_voz", nombre: "Voz a voz" },
  { id: "repetido", nombre: "Cliente que repite" },
  { id: "aliado", nombre: "Aliado" },
  { id: "otro", nombre: "Otro" },
];
export const nombreCanal = (id) => CANALES_VENTA.find((c) => c.id === id)?.nombre || "Sin canal";

export const TOPE_COSTO_RESERVA = 190000; // valor inicial; el que manda es parametros.tope_costo_reserva
export const PALABRA_CLAVE = "PLAN";

/** Tope vigente desde las filas de la tabla parametros (si no está, el valor inicial). */
export function topeDe(filas = []) {
  const v = Number(filas.find((f) => f.clave === "tope_costo_reserva")?.valor);
  return Number.isFinite(v) && v > 0 ? v : TOPE_COSTO_RESERVA;
}

// ── Código de pieza ─────────────────────────────────────

/**
 * Busca un código de pieza en un texto ("Hola, vi el video EP-012…" → "EP-012").
 * Acepta minúsculas y "EP 012" o "EP012", porque la gente lo reescribe a mano.
 */
export function detectarCodigo(texto) {
  const m = String(texto ?? "").match(/\bEP[-\s]?(\d{3,})\b/i);
  return m ? `EP-${m[1]}` : null;
}

/** Canal que se deduce de una pieza: con pauta ese mes → pauta_meta; solo en TikTok → tiktok; si no, Instagram orgánico. */
export function canalDePieza(pieza, gastos = [], mes = null) {
  const codigo = pieza?.codigo;
  if (codigo && gastos.some((g) => g.pieza_codigo === codigo && (g.gasto || 0) > 0 && (!mes || mesDe(g.mes) === mes))) return "pauta_meta";
  if (pieza?.tiktok_estado === "bandeja" && !pieza?.ig_media_id) return "tiktok";
  return "ig_organico";
}

/**
 * Si el mensaje inicial del cliente trae un código EP-xxx, devuelve los campos que faltan: { pieza_codigo, canal }.
 * Nunca pisa lo que ya se llenó a mano. Devuelve {} si no hay nada que cambiar.
 */
export function completarOrigen(cot, { piezas = [], gastos = [] } = {}) {
  const texto = cot?.mensaje_inicial || cot?.cliente?.mensaje_inicial || "";
  const codigo = detectarCodigo(texto);
  if (!codigo) return {};
  const cambios = {};
  if (!cot.pieza_codigo) cambios.pieza_codigo = codigo;
  if (!cot.canal) {
    const pieza = piezas.find((p) => p.codigo === (cot.pieza_codigo || codigo));
    cambios.canal = canalDePieza(pieza || { codigo }, gastos, mesDe(cot.creado_at));
  }
  return cambios;
}

// ── WhatsApp y caption ──────────────────────────────────

export const mensajeWhatsApp = (codigo) => `Hola, vi el video ${codigo} y quiero información del plan`;

/** Enlace de WhatsApp con el código de la pieza. El número viene de Precios → Empresa (nunca del código). */
export function enlaceWhatsApp(numero, codigo) {
  let n = String(numero ?? "").replace(/\D/g, "");
  if (!n || !codigo) return null;
  if (n.length === 10 && n.startsWith("3")) n = `57${n}`; // celular colombiano sin indicativo
  return `https://wa.me/${n}?text=${encodeURIComponent(mensajeWhatsApp(codigo))}`;
}

export const lineaCierre = (palabra = PALABRA_CLAVE) => `Comenta ${(palabra || PALABRA_CLAVE).trim().toUpperCase()} y te mando precios y fechas libres.`;

/** Deja el caption terminando con la frase de cierre (antes de los hashtags). No la repite si ya está. */
export function asegurarCierre(caption, palabra = PALABRA_CLAVE) {
  const linea = lineaCierre(palabra);
  const texto = String(caption ?? "").trim();
  if (texto.toLowerCase().includes(linea.toLowerCase())) return texto;
  if (!texto) return linea;
  const partes = texto.split(/\n\s*\n/);
  const ultima = partes[partes.length - 1].trim();
  if (partes.length > 1 && /^(#[^\s#]+\s*)+$/.test(ultima)) {
    return [...partes.slice(0, -1), linea, ultima].join("\n\n");
  }
  return `${texto}\n\n${linea}`;
}

// ── Informe "Ventas por contenido" ──────────────────────

/** "2026-12-15T…" o "2026-12-01" → "2026-12" (en hora de Colombia cuando trae hora). */
export function mesDe(fecha) {
  if (!fecha) return null;
  const s = String(fecha);
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(s)) return s.slice(0, 7);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-CA", { timeZone: "America/Bogota" }).slice(0, 7);
}

/** Costo por reserva: gasto ÷ reservas. Con 0 reservas no hay división: null. */
export const costoPorReserva = (gasto, reservas) => (reservas > 0 ? Math.round((gasto || 0) / reservas) : null);

/** ¿Hay que marcarlo en rojo? Pasa del tope, o se gastó plata y no hubo reservas. */
export const sobreTope = (gasto, reservas, tope = TOPE_COSTO_RESERVA) =>
  (gasto || 0) > 0 && (reservas === 0 || costoPorReserva(gasto, reservas) > tope);

const fila = (clave, nombre) => ({ clave, nombre, cotizaciones: 0, reservadas: 0, ingresos: 0, gasto: 0 });

function cerrar(filas, tope) {
  return [...filas.values()]
    .map((f) => ({ ...f, costoPorReserva: costoPorReserva(f.gasto, f.reservadas), sobreTope: sobreTope(f.gasto, f.reservadas, tope) }))
    .sort((a, b) => b.reservadas - a.reservadas || b.cotizaciones - a.cotizaciones || b.gasto - a.gasto || a.nombre.localeCompare(b.nombre));
}

/**
 * Ventas por contenido de un mes.
 * cotizaciones: filas de la tabla (se cuenta el mes en que se crearon) · gastos: filas de pauta_gasto
 * piezas: filas de contenido_plan (para mostrar el tema junto al código) · tope: tope_costo_reserva
 * Las cotizaciones descartadas cuentan como creadas, no como reservadas.
 */
export function ventasPorContenido({ cotizaciones = [], gastos = [], piezas = [], mes, tope = TOPE_COSTO_RESERVA }) {
  const delMes = cotizaciones.filter((c) => mesDe(c.creado_at) === mes);
  const gastosMes = gastos.filter((g) => mesDe(g.mes) === mes);
  const tema = (codigo) => piezas.find((p) => p.codigo === codigo)?.tema;

  const porPieza = new Map();
  const porCampana = new Map();
  const porCanal = new Map();
  const sumar = (mapa, clave, nombre, c) => {
    if (!mapa.has(clave)) mapa.set(clave, fila(clave, nombre));
    const f = mapa.get(clave);
    f.cotizaciones++;
    if (c.estado === "reservada") { f.reservadas++; f.ingresos += Math.round(c.totales?.total || 0); }
  };
  const gastar = (mapa, clave, nombre, g) => {
    if (!mapa.has(clave)) mapa.set(clave, fila(clave, nombre));
    mapa.get(clave).gasto += g.gasto || 0;
  };

  for (const c of delMes) {
    sumar(porPieza, c.pieza_codigo || "", c.pieza_codigo ? `${c.pieza_codigo}${tema(c.pieza_codigo) ? ` · ${tema(c.pieza_codigo)}` : ""}` : "Sin código", c);
    sumar(porCampana, c.campana || "", c.campana || "Sin campaña", c);
    sumar(porCanal, c.canal || "", nombreCanal(c.canal), c);
  }
  for (const g of gastosMes) {
    if (g.pieza_codigo) gastar(porPieza, g.pieza_codigo, `${g.pieza_codigo}${tema(g.pieza_codigo) ? ` · ${tema(g.pieza_codigo)}` : ""}`, g);
    gastar(porCampana, g.campana || "", g.campana || "Sin campaña", g);
    gastar(porCanal, "pauta_meta", nombreCanal("pauta_meta"), g); // el gasto registrado es pauta en Meta
  }

  const reservadas = delMes.filter((c) => c.estado === "reservada");
  const gasto = gastosMes.reduce((a, g) => a + (g.gasto || 0), 0);
  return {
    mes,
    porPieza: cerrar(porPieza, tope),
    porCampana: cerrar(porCampana, tope),
    porCanal: cerrar(porCanal, tope),
    totales: {
      cotizaciones: delMes.length,
      reservadas: reservadas.length,
      ingresos: reservadas.reduce((a, c) => a + Math.round(c.totales?.total || 0), 0),
      gasto,
      conversaciones: gastosMes.reduce((a, g) => a + (g.conversaciones || 0), 0),
      costoPorReserva: costoPorReserva(gasto, reservadas.length),
      sobreTope: sobreTope(gasto, reservadas.length, tope),
      sinCanal: delMes.filter((c) => !c.canal).length,
    },
  };
}

// ── Lista de tomas ──────────────────────────────────────

export const PLANOS = ["general", "medio", "detalle", "pov"];

/** Limpia la lista de tomas que devuelve la IA: plano válido, segundos numéricos, lugar siempre lleno. */
export function normalizarTomas(tomas = []) {
  if (!Array.isArray(tomas)) return [];
  return tomas
    .filter((t) => t && (t.accion || t.lugar))
    .map((t) => {
      const plano = String(t.plano || "").toLowerCase().trim();
      const seg = Number(String(t.segundos ?? "").replace(",", "."));
      return {
        escena: t.escena ?? null,
        plano: PLANOS.includes(plano) ? plano : "medio",
        lugar: String(t.lugar || "").trim() || "Sin lugar",
        accion: String(t.accion || "").trim(),
        segundos: Number.isFinite(seg) && seg > 0 ? seg : 3,
        hora_luz: String(t.hora_luz || "").trim(),
        nota: String(t.nota || "").trim(),
        grabada: !!t.grabada,
      };
    });
}

/** Agrupa por lugar (en el orden en que aparecen) para grabar todo lo de un sitio en una sola salida. */
export function agruparPorLugar(tomas = []) {
  const grupos = new Map();
  tomas.forEach((t, i) => {
    const clave = String(t.lugar || "Sin lugar").trim().toLowerCase();
    if (!grupos.has(clave)) grupos.set(clave, { lugar: String(t.lugar || "Sin lugar").trim(), tomas: [] });
    grupos.get(clave).tomas.push({ ...t, i });
  });
  return [...grupos.values()].map((g) => ({ ...g, total: g.tomas.length, grabadas: g.tomas.filter((t) => t.grabada).length }));
}

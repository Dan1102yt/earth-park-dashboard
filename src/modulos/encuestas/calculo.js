// Encuestas de satisfacción (Google Forms → hoja de Google, una pestaña por plan).
// Funciones puras: convierten las filas de la hoja en respuestas y calculan los indicadores.
// Las preguntas se reconocen por palabras clave (sin tildes ni mayúsculas), así que
// un cambio pequeño en la redacción del formulario no rompe el tablero.

export const PLANES = [
  { id: "pasadia", nombre: "Pasadía", claves: ["pasadia"] },
  { id: "2D1N", nombre: "Conoce y descansa en Macanal", claves: ["2d1n", "conoce y descansa"] },
  { id: "3D2N", nombre: "Tesoros del Valle de Tenza", claves: ["3d2n", "tesoros del valle"] },
];

export const normalizar = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Plan según el título de la pestaña o del formulario. Devuelve el objeto de PLANES o null. */
export function detectarPlan(...textos) {
  for (const t of textos) {
    const n = normalizar(t).replace(/\s/g, "");
    const conEspacios = normalizar(t);
    const plan = PLANES.find((p) => p.claves.some((c) => n.includes(c.replace(/\s/g, "")) || conEspacios.includes(c)));
    if (plan) return plan;
  }
  return null;
}

// ── Lectura de valores ───────────────────────────────────

const PALABRAS_NOTA = { "muy malo": 1, "muy mala": 1, malo: 2, mala: 2, regular: 3, bueno: 4, buena: 4, excelente: 5 };

/** Nota 1–5 de una celda de cuadrícula ("4", "5 - Excelente", "Bueno"). Vacío o "No aplica" → null. */
export function notaCuadricula(valor) {
  const n = normalizar(valor);
  if (!n) return null;
  const m = n.match(/^([1-5])(\D|$)/);
  if (m) return Number(m[1]);
  for (const [palabra, nota] of Object.entries(PALABRAS_NOTA).sort((a, b) => b[0].length - a[0].length)) {
    if (n.startsWith(palabra)) return nota;
  }
  return null;
}

function numero(valor, min, max) {
  const m = normalizar(valor).match(/\d+([.,]\d+)?/);
  if (!m) return null;
  const v = Number(m[0].replace(",", "."));
  return v >= min && v <= max ? v : null;
}

const esSi = (valor) => /^si\b/.test(normalizar(valor)) || normalizar(valor).startsWith("definitiv");

/** Fecha ISO (AAAA-MM-DD) desde "15/12/2026", "2026-12-15" o "15/12/2026 10:30:00". */
export function fechaISO(valor) {
  const s = String(valor ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // Colombia: día/mes/año
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

// ── Reconocer columnas ───────────────────────────────────

const CUADRICULA = /^(.*?)\s*\[(.+)\]\s*$/;

/** Tipo de la categoría de una cuadrícula: "experiencias" u "operacion". */
export function tipoCategoria(categoria) {
  return normalizar(categoria).includes("experienc") ? "experiencias" : "operacion";
}

export function mapearColumnas(encabezados) {
  const col = { cuadriculas: [] };
  encabezados.forEach((h, i) => {
    const g = String(h ?? "").match(CUADRICULA);
    if (g) {
      col.cuadriculas.push({ i, categoria: g[1].trim(), item: g[2].trim(), tipo: tipoCategoria(g[1]) });
      return;
    }
    const n = normalizar(h);
    const poner = (clave) => { if (col[clave] === undefined) col[clave] = i; };
    if (n.includes("marca temporal") || n === "timestamp") poner("marca");
    else if (n.includes("fecha") && n.includes("visita")) poner("fechaVisita");
    else if (n.includes("recomiend")) poner("nps");
    else if (n.includes("satisf")) poner("satisfaccion");
    else if (n.includes("prometimos") || n.includes("promet")) poner("promesa");
    else if (n.includes("volver")) poner("volver");
    else if (n.includes("supiste") || n.includes("enteraste")) poner("canal");
    else if (n.includes("disfrut")) poner("disfruto");
    else if (n.includes("mejorar")) poner("mejoraria");
    else if (n.includes("whatsapp") && /acept|autoriz|escrib|recib/.test(n)) poner("whatsapp");
    else if (n.includes("celular") || n.includes("telefono") || n.includes("numero de contacto")) poner("celular");
    else if (n.includes("whatsapp")) poner("whatsapp");
    else if (n.includes("imagen") || n.includes("foto")) poner("imagenes");
    else if (n.includes("nombre")) poner("nombre");
  });
  return col;
}

// ── Pestaña → respuestas ─────────────────────────────────

/** Convierte una pestaña ({ titulo, values }) en respuestas normalizadas. */
export function parsearPestaña({ titulo = "", values = [] } = {}, tituloFormulario = "") {
  const [encabezados = [], ...filas] = values;
  const plan = detectarPlan(titulo, tituloFormulario);
  const col = mapearColumnas(encabezados);
  const celda = (fila, clave) => (col[clave] === undefined ? "" : String(fila[col[clave]] ?? "").trim());

  return filas
    .filter((f) => f.some((v) => String(v ?? "").trim()))
    .map((f) => ({
      plan: plan?.id ?? null,
      planNombre: plan?.nombre ?? titulo,
      fecha: fechaISO(celda(f, "fechaVisita")) || fechaISO(celda(f, "marca")),
      nombre: celda(f, "nombre"),
      celular: celda(f, "celular"),
      nps: numero(celda(f, "nps"), 0, 10),
      satisfaccion: numero(celda(f, "satisfaccion"), 1, 10),
      promesaCumplida: col.promesa === undefined || !celda(f, "promesa") ? null : normalizar(celda(f, "promesa")).startsWith("si, todo"),
      volveria: col.volver === undefined || !celda(f, "volver") ? null : esSi(celda(f, "volver")),
      aceptaWhatsapp: col.whatsapp === undefined || !celda(f, "whatsapp") ? null : esSi(celda(f, "whatsapp")),
      autorizaImagenes: col.imagenes === undefined || !celda(f, "imagenes") ? null : esSi(celda(f, "imagenes")),
      canales: celda(f, "canal").split(/,\s+/).map((c) => c.trim()).filter(Boolean),
      disfruto: celda(f, "disfruto"),
      mejoraria: celda(f, "mejoraria"),
      notas: col.cuadriculas.map((c) => ({ categoria: c.categoria, item: c.item, tipo: c.tipo, nota: notaCuadricula(f[c.i]) })),
    }));
}

/** Todas las pestañas de la respuesta del Worker → lista única de respuestas. */
export function parsearEncuestas(pestañas = []) {
  return pestañas.flatMap((p) => parsearPestaña(p));
}

export function filtrarRespuestas(respuestas, { plan = "", desde = "", hasta = "" } = {}) {
  return respuestas.filter((r) => {
    if (plan && r.plan !== plan) return false;
    if ((desde || hasta) && !r.fecha) return false;
    if (desde && r.fecha < desde) return false;
    if (hasta && r.fecha > hasta) return false;
    return true;
  });
}

// ── Indicadores ──────────────────────────────────────────

const pct = (parte, total) => (total ? Math.round((parte / total) * 1000) / 10 : null);
const promedio = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

/** NPS = % promotores (9–10) − % detractores (0–6). Redondeado a entero. */
export function calcularNPS(notas) {
  const v = notas.filter((n) => n !== null && n !== undefined);
  if (!v.length) return { nps: null, promotores: 0, pasivos: 0, detractores: 0, total: 0 };
  const promotores = v.filter((n) => n >= 9).length;
  const detractores = v.filter((n) => n <= 6).length;
  return {
    nps: Math.round(((promotores - detractores) / v.length) * 100),
    promotores,
    pasivos: v.length - promotores - detractores,
    detractores,
    total: v.length,
  };
}

function porcentajeSi(respuestas, campo) {
  const v = respuestas.filter((r) => r[campo] !== null);
  return pct(v.filter((r) => r[campo]).length, v.length);
}

/** Ranking por ítem de cuadrícula, de mejor a peor nota. Marca "aMejorar" en las 3 más bajas con nota < 4. */
export function ranking(respuestas, tipo) {
  const grupos = new Map();
  for (const r of respuestas) {
    for (const n of r.notas) {
      if (n.tipo !== tipo || n.nota === null) continue;
      const clave = `${n.categoria}|${n.item}`;
      if (!grupos.has(clave)) grupos.set(clave, { categoria: n.categoria, item: n.item, notas: [] });
      grupos.get(clave).notas.push(n.nota);
    }
  }
  const lista = [...grupos.values()]
    .map((g) => ({ categoria: g.categoria, item: g.item, promedio: promedio(g.notas), respuestas: g.notas.length }))
    .sort((a, b) => b.promedio - a.promedio || a.item.localeCompare(b.item));
  const bajas = new Set([...lista].reverse().filter((x) => x.promedio < 4).slice(0, 3));
  return lista.map((x) => ({ ...x, aMejorar: bajas.has(x) }));
}

export function conteoCanales(respuestas) {
  const c = {};
  for (const r of respuestas) for (const canal of r.canales) c[canal] = (c[canal] || 0) + 1;
  return Object.entries(c).map(([canal, total]) => ({ canal, total })).sort((a, b) => b.total - a.total || a.canal.localeCompare(b.canal));
}

export function resumirEncuestas(respuestas) {
  const nps = calcularNPS(respuestas.map((r) => r.nps));
  const porFecha = [...respuestas].sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
  return {
    respuestas: respuestas.length,
    ...nps,
    satisfaccion: promedio(respuestas.map((r) => r.satisfaccion).filter((x) => x !== null)),
    promesa: porcentajeSi(respuestas, "promesaCumplida"),
    volveria: porcentajeSi(respuestas, "volveria"),
    whatsapp: porcentajeSi(respuestas, "aceptaWhatsapp"),
    experiencias: ranking(respuestas, "experiencias"),
    operacion: ranking(respuestas, "operacion"),
    canales: conteoCanales(respuestas),
    comentarios: porFecha
      .filter((r) => r.disfruto || r.mejoraria)
      .map((r) => ({ fecha: r.fecha, plan: r.planNombre, disfruto: r.disfruto, mejoraria: r.mejoraria })),
    autorizanImagenes: porFecha.filter((r) => r.autorizaImagenes).map((r) => ({ nombre: r.nombre, celular: r.celular, fecha: r.fecha, plan: r.planNombre })),
    aceptanWhatsapp: porFecha.filter((r) => r.aceptaWhatsapp).map((r) => ({ nombre: r.nombre, celular: r.celular, fecha: r.fecha, plan: r.planNombre })),
  };
}

/** Filas del CSV del resumen (sin nombres ni celulares). */
export function filasResumenCSV(resumen) {
  const f = (seccion, indicador, valor, detalle = "") => ({ seccion, indicador, valor: valor ?? "", detalle });
  return [
    f("General", "Respuestas", resumen.respuestas),
    f("General", "NPS", resumen.nps, `${resumen.promotores} promotores, ${resumen.pasivos} pasivos, ${resumen.detractores} detractores`),
    f("General", "Satisfacción promedio (1-10)", resumen.satisfaccion),
    f("General", "% promesa cumplida", resumen.promesa),
    f("General", "% volvería", resumen.volveria),
    f("General", "% acepta WhatsApp", resumen.whatsapp),
    ...resumen.experiencias.map((x) => f("Experiencias", x.item, x.promedio, `${x.respuestas} respuestas${x.aMejorar ? " · a mejorar" : ""}`)),
    ...resumen.operacion.map((x) => f("Operación", x.item, x.promedio, `${x.respuestas} respuestas${x.aMejorar ? " · a mejorar" : ""}`)),
    ...resumen.canales.map((x) => f("Canales", x.canal, x.total)),
  ];
}

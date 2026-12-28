// Encuestas de satisfacción (Google Forms → hoja de Google, una pestaña por grupo o por plan).
// Funciones puras: convierten las filas de la hoja en respuestas y calculan los indicadores.
//
// Lee dos tipos de formulario:
//  - La plantilla del script (cuadrículas "Pregunta [fila]", NPS, canal, promesa, volverías).
//  - Los formularios que se diseñan a mano para cada grupo: cada experiencia es una pregunta suelta,
//    con escala de 1 a 5 o de 1 a 10, y la pestaña se llama como el grupo ("Pasadía – Bomberos Tocancipá")
//    o "Respuestas de formulario N".
// Los encabezados se normalizan (minúsculas, sin tildes ni signos) antes de buscar palabras clave,
// así que errores como "Què", "dela" o "guia" no rompen la lectura.

export const PLANES = [
  { id: "pasadia", nombre: "Pasadía", claves: ["pasadia", "hollywood boyacense"] },
  { id: "2D1N", nombre: "Conoce y descansa en Macanal", claves: ["2d1n", "conoce y descansa"] },
  { id: "3D2N", nombre: "Tesoros del Valle de Tenza", claves: ["3d2n", "tesoros"] },
  { id: "noche_desayuno", nombre: "Noche con desayuno", claves: ["noche con desayuno"] },
];

export const CATEGORIAS = [
  { id: "experiencias", nombre: "Experiencias Earth Park" },
  { id: "equipo", nombre: "Equipo y guianza" },
  { id: "comida", nombre: "Comida" },
  { id: "aliados", nombre: "Aliados y recorridos externos" },
  { id: "operacion", nombre: "Operación" },
];

/** Minúsculas, sin tildes ni signos, espacios simples. */
export const normalizar = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();

const tiene = (n, ...palabras) => palabras.some((p) => n.includes(p));

/** Plan según la pestaña, el título del formulario o cualquier encabezado. Devuelve el objeto de PLANES o null. */
export function detectarPlan(...textos) {
  for (const t of textos.flat()) {
    const n = normalizar(t);
    const junto = n.replace(/\s/g, "");
    const plan = PLANES.find((p) => p.claves.some((c) => n.includes(c) || junto.includes(c.replace(/\s/g, ""))));
    if (plan) return plan;
  }
  return null;
}

// ── Lectura de valores ───────────────────────────────────

const PALABRAS_NOTA = [["muy malo", 1], ["muy mala", 1], ["malo", 2], ["mala", 2], ["regular", 3], ["bueno", 4], ["buena", 4], ["excelente", 5]];

/** Nota 1–5 de una celda de cuadrícula ("4", "5 - Excelente", "Bueno"). Vacío o "No aplica" → null. */
export function notaCuadricula(valor) {
  const n = normalizar(valor);
  if (!n) return null;
  const m = n.match(/^([1-5])(\D|$)/);
  if (m) return Number(m[1]);
  const p = PALABRAS_NOTA.find(([palabra]) => n.startsWith(palabra));
  return p ? p[1] : null;
}

/** Número exacto de una celda ("8", "4,5"). Texto u otra cosa → null. */
function numeroExacto(valor) {
  const s = String(valor ?? "").trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

function numero(valor, min, max) {
  const v = numeroExacto(valor) ?? (String(valor ?? "").match(/\d+/) ? Number(String(valor).match(/\d+/)[0]) : null);
  return v !== null && v >= min && v <= max ? v : null;
}

const esSi = (valor) => /^(si\b|definitiv|autorizo\b|acepto\b)/.test(normalizar(valor));

/** Fecha ISO (AAAA-MM-DD) desde "15/12/2026", "2026-12-15" o "15/12/2026 10:30:00". */
export function fechaISO(valor) {
  const s = String(valor ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // Colombia: día/mes/año
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/** "María Fernanda López Pérez" → "María L." (nombre e inicial del apellido). */
export function nombreCorto(nombre) {
  const p = String(nombre ?? "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "Anónimo";
  if (p.length === 1) return p[0];
  const apellido = p.length >= 4 ? p[2] : p[1];
  return `${p[0]} ${apellido[0].toUpperCase()}.`;
}

/** Respuestas vacías de "Qué mejorar": "Ninguna", "Todo bien", "Nada"… */
export function esRespuestaVacia(texto) {
  const n = normalizar(texto).replace(/\b(gracias|por ahora|de momento|jaja|jajaja)\b/g, "").replace(/\s+/g, " ").trim();
  return !n || /^(ningun[ao]?( (recomendacion|sugerencia|comentario|mejora)s?)?|nada( que mejorar)?|no|na|n a|no aplica|ok|okay|no tengo( ninguna?)?|sin (recomendaciones|sugerencias|comentarios)|todo (estuvo )?(muy )?(bien|excelente|perfecto|super|genial|chevere)( todo)?)$/.test(n);
}

// ── Reconocer columnas ───────────────────────────────────

const CUADRICULA = /^(.*?)\s*\[(.+)\]\s*$/;

/** Categoría del ranking según el texto de la pregunta. `respaldo` para lo que no encaje. */
export function categoriaDe(texto, respaldo = "experiencias") {
  const n = normalizar(texto);
  if (tiene(n, "guia")) return "equipo";
  if (tiene(n, "aliment", "almuerzo", "desayuno", "cena", "comida")) return "comida";
  if (tiene(n, "externa", "aliado", "macantour", "somondoco", "minero", "mineria", "lancha", "mirador", "mural", "cascada")) return "aliados";
  return respaldo;
}

/** Etiqueta corta de una pregunta suelta: "Como evaluas la visita al Mirador…?" → "Visita al Mirador…". */
export function etiquetaPregunta(encabezado) {
  let s = String(encabezado ?? "").replace(/^[¿¡\s]+/, "").replace(/[?:….\s]+$/, "").trim();
  s = s.replace(/^(en general,?\s*)?(c[oó]mo eval[uú]as|qu[eé] calificaci[oó]n das|cu[aá]l es (tu evaluaci[oó]n|la calificaci[oó]n)|tu evaluaci[oó]n)(\s+en general)?,?\s*(de\s+|del\s+)?(la\s+|el\s+|los\s+|las\s+|a\s+)?/i, "");
  return s ? s[0].toUpperCase() + s.slice(1) : String(encabezado ?? "");
}

/** Nombre del aliado que trae el encabezado: "…de nuestro aliado Robinson…" → "Robinson". */
export function aliadoDe(encabezado) {
  const m = String(encabezado ?? "").match(/aliad[oa]s?\s+(.+)/i);
  if (!m) return "Aliado";
  return m[1].split(/[…?¿:,(]|\.\.\.|\s+por\s+|\s+que\s+/)[0].replace(/^(el|la|los|las)\s+/i, "").trim() || "Aliado";
}

/** Escala de una columna de calificación: 10 si el encabezado lo dice o si algún valor pasa de 5. */
function escalaDe(encabezadoNorm, valores) {
  if (/\b[01] a 10\b/.test(encabezadoNorm) || valores.some((v) => v > 5)) {
    const desde = /\b0 a 10\b/.test(encabezadoNorm) || valores.some((v) => v === 0) ? 0 : 1;
    return { escala: 10, desde };
  }
  return { escala: 5, desde: valores.some((v) => v === 0) ? 0 : 1 };
}

const redondear = (x) => Math.round(x * 10) / 10;

/** Convierte una nota a la escala de 1 a 5. */
export function a5(valor, escala, desde = 1) {
  if (valor === null || valor === undefined) return null;
  if (escala === 5 && desde === 1) return valor;
  return redondear(Math.min(5, Math.max(1, 1 + ((valor - desde) * 4) / (escala - desde))));
}

/**
 * Clasifica las columnas de una pestaña mirando el encabezado y los datos.
 * Devuelve { marca, fechaVisita, nombre, celular, …: índice, calificaciones: [...], textos: [...], cuadriculas: [...] }.
 */
export function mapearColumnas(encabezados, filas = []) {
  const col = { cuadriculas: [], calificaciones: [], textos: [] };
  const satisfaccionCandidatas = [];
  const poner = (clave, i) => { if (col[clave] === undefined) { col[clave] = i; return true; } return false; };
  // Dos preguntas con la misma etiqueta en la misma pestaña (p. ej. dos guías) no se mezclan: la segunda usa la pregunta completa
  const usadas = new Set();
  const calificacion = (base, categoria) => {
    let item = etiquetaPregunta(base.pregunta);
    if (usadas.has(normalizar(item))) item = base.pregunta.replace(/^[¿¡\s]+/, "").replace(/[?:….\s]+$/, "");
    usadas.add(normalizar(item));
    col.calificaciones.push({ ...base, item, clave: normalizar(item), categoria });
  };

  encabezados.forEach((h, i) => {
    const crudo = String(h ?? "");
    const g = crudo.match(CUADRICULA);
    if (g) {
      const tipo = normalizar(g[1]).includes("experienc") ? "experiencias" : "operacion";
      col.cuadriculas.push({ i, item: g[2].trim(), categoria: categoriaDe(g[2], tipo) });
      return;
    }
    const n = normalizar(crudo);
    const llenas = filas.map((f) => String(f[i] ?? "").trim()).filter(Boolean);
    const nums = llenas.map(numeroExacto);
    const esCalificacion = llenas.length > 0 && nums.every((v) => v !== null && v >= 0 && v <= 10);
    const numericaOVacia = !llenas.length || esCalificacion;

    if (tiene(n, "marca temporal") || n === "timestamp") { if (poner("marca", i)) return; }
    if (tiene(n, "fecha") && tiene(n, "visita")) { if (poner("fechaVisita", i)) return; }
    if (tiene(n, "recomiend") && numericaOVacia) { if (poner("nps", i)) return; }
    if (tiene(n, "whatsapp") && /acept|autoriz|escrib|recib/.test(n)) { if (poner("whatsapp", i)) return; }
    if (tiene(n, "celular", "telefono", "numero de contacto")) { if (poner("celular", i)) return; }
    if (tiene(n, "whatsapp")) { if (poner("whatsapp", i)) return; }
    if (tiene(n, "imagen", "foto") && !esCalificacion) { if (poner("imagenes", i)) return; }
    if (/^(tu )?nombres?\b/.test(n)) { if (poner("nombre", i)) return; }
    if (tiene(n, "supiste", "enteraste")) { if (poner("canal", i)) return; }
    if (tiene(n, "prometimos")) { if (poner("promesa", i)) return; }
    if (tiene(n, "volver") && !esCalificacion) { if (poner("volver", i)) return; }
    if (tiene(n, "disfrut") && tiene(n, "elige", "opcion", "atraccion", "estacion")) { if (poner("favorita", i)) return; }

    if (esCalificacion) {
      const valores = nums;
      const base = { i, pregunta: crudo.trim(), ...escalaDe(n, valores) };
      if (tiene(n, "satisf") || (tiene(n, "en general") && tiene(n, "experiencia vivida", "toda la experiencia"))) {
        satisfaccionCandidatas.push({ ...base, todoElDia: tiene(n, "todo el dia") });
        return;
      }
      if (tiene(n, "en general") && tiene(n, "extern")) { if (col.resumenAliados === undefined) { col.resumenAliados = base; return; } }
      calificacion(base, categoriaDe(crudo));
      return;
    }

    // Textos abiertos
    let tipo = "comentario";
    let pregunta = etiquetaPregunta(crudo);
    let aliado = null;
    if (tiene(n, "publicar en redes")) tipo = "testimonio";
    else if (tiene(n, "aliado")) { tipo = "aliado"; aliado = aliadoDe(crudo); }
    else if (tiene(n, "recomendacion", "sugerencia", "mejorar")) tipo = "mejorar";
    else if (tiene(n, "disfrut")) pregunta = "Lo que más disfrutó";
    col.textos.push({ i, tipo, pregunta, aliado });
  });

  if (satisfaccionCandidatas.length) {
    const elegida = satisfaccionCandidatas.find((c) => c.todoElDia) || satisfaccionCandidatas[0];
    col.satisfaccion = elegida;
    for (const c of satisfaccionCandidatas.filter((x) => x !== elegida)) {
      calificacion(c, "experiencias");
    }
  }
  return col;
}

// ── Pestaña → respuestas ─────────────────────────────────

/** Convierte una pestaña ({ titulo, values }) en respuestas normalizadas. El título de la pestaña es el grupo. */
export function parsearPestaña({ titulo = "", values = [] } = {}, tituloFormulario = "") {
  const [encabezados = [], ...todas] = values;
  const filas = todas.filter((f) => f.some((v) => String(v ?? "").trim()));
  const plan = detectarPlan(titulo, tituloFormulario, encabezados);
  const col = mapearColumnas(encabezados, filas);
  const texto = (fila, clave) => (col[clave] === undefined ? "" : String(fila[col[clave]] ?? "").trim());
  const siNo = (fila, clave) => (col[clave] === undefined || !texto(fila, clave) ? null : esSi(texto(fila, clave)));
  const preguntado = {
    nps: col.nps !== undefined,
    canal: col.canal !== undefined,
    volver: col.volver !== undefined,
    promesa: col.promesa !== undefined,
    whatsapp: col.whatsapp !== undefined,
    satisfaccion: col.satisfaccion !== undefined,
  };

  return filas.map((f) => {
    const sat = col.satisfaccion ? numeroExacto(f[col.satisfaccion.i]) : null;
    const notas = [
      ...col.cuadriculas.map((c) => {
        const nota = notaCuadricula(f[c.i]);
        return { categoria: c.categoria, item: c.item, clave: normalizar(c.item), pregunta: c.item, valor: nota, escala: 5, nota };
      }),
      ...col.calificaciones.map((c) => {
        const valor = numeroExacto(f[c.i]);
        return { categoria: c.categoria, item: c.item, clave: c.clave, pregunta: c.pregunta, valor, escala: c.escala, nota: a5(valor, c.escala, c.desde) };
      }),
    ];
    const ra = col.resumenAliados ? numeroExacto(f[col.resumenAliados.i]) : null;
    return {
      grupo: titulo,
      plan: plan?.id ?? null,
      planNombre: plan?.nombre ?? "Sin plan",
      fecha: fechaISO(texto(f, "fechaVisita")) || fechaISO(texto(f, "marca")),
      nombre: texto(f, "nombre"),
      celular: texto(f, "celular"),
      nps: col.nps === undefined ? null : numero(texto(f, "nps"), 0, 10),
      satisfaccion: sat === null ? null : col.satisfaccion.escala === 10 ? sat : redondear(sat * 2),
      promesaCumplida: col.promesa === undefined || !texto(f, "promesa") ? null : normalizar(texto(f, "promesa")).startsWith("si todo"),
      volveria: siNo(f, "volver"),
      aceptaWhatsapp: siNo(f, "whatsapp"),
      autorizaImagenes: siNo(f, "imagenes"),
      canales: texto(f, "canal").split(/,\s+/).map((c) => c.trim()).filter(Boolean),
      favorita: texto(f, "favorita"),
      notas,
      resumenAliados: ra === null ? null : { valor: ra, escala: col.resumenAliados.escala, nota: a5(ra, col.resumenAliados.escala, col.resumenAliados.desde) },
      textos: col.textos
        .map((t) => ({ tipo: t.tipo, pregunta: t.pregunta, aliado: t.aliado, texto: String(f[t.i] ?? "").trim() }))
        .filter((t) => t.texto && !(t.tipo === "mejorar" && esRespuestaVacia(t.texto))),
      preguntado,
    };
  });
}

/** Todas las pestañas de la respuesta del Worker → lista única de respuestas. */
export function parsearEncuestas(pestañas = []) {
  return pestañas.flatMap((p) => parsearPestaña(p));
}

export function filtrarRespuestas(respuestas, { plan = "", grupo = "", desde = "", hasta = "" } = {}) {
  return respuestas.filter((r) => {
    if (plan && r.plan !== plan) return false;
    if (grupo && r.grupo !== grupo) return false;
    if ((desde || hasta) && !r.fecha) return false;
    if (desde && r.fecha < desde) return false;
    if (hasta && r.fecha > hasta) return false;
    return true;
  });
}

// ── Indicadores ──────────────────────────────────────────

const pct = (parte, total) => (total ? Math.round((parte / total) * 1000) / 10 : null);
const promedio = (xs) => (xs.length ? redondear(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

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

/**
 * Ranking por pregunta dentro de una categoría, de mejor a peor nota (1–5).
 * Marca "aMejorar" en las 3 más bajas con nota < 4. Guarda también el promedio en la escala original.
 */
export function ranking(respuestas, categoria) {
  const grupos = new Map();
  for (const r of respuestas) {
    for (const n of r.notas) {
      if (n.categoria !== categoria || n.nota === null) continue;
      if (!grupos.has(n.clave)) grupos.set(n.clave, { item: n.item, pregunta: n.pregunta, notas: [], valores: [], escalas: new Set() });
      const g = grupos.get(n.clave);
      g.notas.push(n.nota);
      g.valores.push(n.valor);
      g.escalas.add(n.escala);
    }
  }
  const lista = [...grupos.values()]
    .map((g) => {
      const escala = g.escalas.size === 1 ? [...g.escalas][0] : null;
      return { item: g.item, pregunta: g.pregunta, promedio: promedio(g.notas), escala, promedioOriginal: escala ? promedio(g.valores) : null, respuestas: g.notas.length };
    })
    .sort((a, b) => b.promedio - a.promedio || a.item.localeCompare(b.item));
  const bajas = new Set([...lista].reverse().filter((x) => x.promedio < 4).slice(0, 3));
  return lista.map((x) => ({ ...x, aMejorar: bajas.has(x) }));
}

function conteo(valores, clave) {
  const c = {};
  for (const v of valores) c[v] = (c[v] || 0) + 1;
  return Object.entries(c).map(([k, total]) => ({ [clave]: k, total })).sort((a, b) => b.total - a.total || a[clave].localeCompare(b[clave]));
}

export const conteoCanales = (respuestas) => conteo(respuestas.flatMap((r) => r.canales), "canal");

/**
 * Tasa de respuesta por grupo: respuestas ÷ personas del grupo (guardadas en parametros.encuestas_grupos).
 * El total solo suma los grupos que tienen personas registradas.
 */
export function tasaRespuesta(respuestas, personasPorGrupo = {}) {
  const porGrupo = new Map();
  for (const r of respuestas) {
    if (!porGrupo.has(r.grupo)) porGrupo.set(r.grupo, { grupo: r.grupo, plan: r.planNombre, respuestas: 0, fechas: [] });
    const g = porGrupo.get(r.grupo);
    g.respuestas++;
    if (r.fecha) g.fechas.push(r.fecha);
  }
  const grupos = [...porGrupo.values()].map(({ fechas, ...g }) => {
    const personas = Number(personasPorGrupo[g.grupo]) > 0 ? Number(personasPorGrupo[g.grupo]) : null;
    const orden = [...fechas].sort();
    return { ...g, personas, tasa: personas ? pct(g.respuestas, personas) : null, desde: orden[0] || null, hasta: orden.at(-1) || null };
  }).sort((a, b) => (b.hasta || "").localeCompare(a.hasta || "") || a.grupo.localeCompare(b.grupo));
  const conPersonas = grupos.filter((g) => g.personas);
  const resp = conPersonas.reduce((a, g) => a + g.respuestas, 0);
  const personas = conPersonas.reduce((a, g) => a + g.personas, 0);
  return { grupos, total: { respuestas: resp, personas, tasa: personas ? pct(resp, personas) : null } };
}

export function resumirEncuestas(respuestas, personasPorGrupo = {}) {
  const nps = calcularNPS(respuestas.map((r) => r.nps));
  const porFecha = [...respuestas].sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
  const textos = (tipo) => porFecha.flatMap((r) => r.textos.filter((t) => t.tipo === tipo).map((t) => ({ ...t, fecha: r.fecha, plan: r.planNombre, grupo: r.grupo, r })));
  const preguntado = Object.fromEntries(["nps", "canal", "volver", "promesa", "whatsapp", "satisfaccion"].map((k) => [k, respuestas.some((r) => r.preguntado?.[k])]));

  const aliados = {};
  for (const t of textos("aliado")) (aliados[t.aliado] ||= []).push({ texto: t.texto, fecha: t.fecha, grupo: t.grupo });
  const ra = respuestas.map((r) => r.resumenAliados).filter(Boolean);
  const escalaRA = new Set(ra.map((x) => x.escala));

  return {
    respuestas: respuestas.length,
    ...nps,
    preguntado,
    satisfaccion: promedio(respuestas.map((r) => r.satisfaccion).filter((x) => x !== null)),
    promesa: porcentajeSi(respuestas, "promesaCumplida"),
    volveria: porcentajeSi(respuestas, "volveria"),
    whatsapp: porcentajeSi(respuestas, "aceptaWhatsapp"),
    categorias: CATEGORIAS.map((c) => ({ ...c, items: ranking(respuestas, c.id) })).filter((c) => c.items.length),
    resumenAliados: ra.length
      ? { promedio: promedio(ra.map((x) => x.nota)), escala: escalaRA.size === 1 ? [...escalaRA][0] : null, promedioOriginal: escalaRA.size === 1 ? promedio(ra.map((x) => x.valor)) : null, respuestas: ra.length }
      : null,
    favoritas: conteo(respuestas.map((r) => r.favorita).filter(Boolean), "estacion"),
    canales: conteoCanales(respuestas),
    tasa: tasaRespuesta(respuestas, personasPorGrupo),
    comentarios: textos("comentario").map(({ r, ...t }) => ({ pregunta: t.pregunta, texto: t.texto, fecha: t.fecha, plan: t.plan, grupo: t.grupo })),
    mejorar: textos("mejorar").map(({ r, ...t }) => ({ texto: t.texto, fecha: t.fecha, plan: t.plan, grupo: t.grupo })),
    testimonios: textos("testimonio").map(({ r, ...t }) => ({ texto: t.texto, fecha: t.fecha, grupo: t.grupo, nombreCorto: nombreCorto(r.nombre), autorizaImagenes: r.autorizaImagenes === true })),
    aliados: Object.entries(aliados).map(([aliado, comentarios]) => ({ aliado, comentarios })).sort((a, b) => a.aliado.localeCompare(b.aliado)),
    autorizanImagenes: porFecha.filter((r) => r.autorizaImagenes).map((r) => ({ nombre: r.nombre, celular: r.celular, fecha: r.fecha, plan: r.planNombre, grupo: r.grupo })),
    aceptanWhatsapp: porFecha.filter((r) => r.aceptaWhatsapp).map((r) => ({ nombre: r.nombre, celular: r.celular, fecha: r.fecha, plan: r.planNombre, grupo: r.grupo })),
  };
}

/** Filas del CSV del resumen: solo indicadores (sin nombres, celulares ni textos). */
export function filasResumenCSV(resumen) {
  const f = (seccion, indicador, valor, detalle = "") => ({ seccion, indicador, valor: valor ?? "", detalle });
  const noPreg = (k, v) => (resumen.preguntado[k] ? v : "No se preguntó");
  const original = (x) => (x.escala === 10 && x.promedioOriginal !== null ? `${x.promedioOriginal} de 10 · ` : "");
  return [
    f("General", "Respuestas", resumen.respuestas),
    f("General", "Tasa de respuesta (%)", resumen.tasa.total.tasa, resumen.tasa.total.personas ? `${resumen.tasa.total.respuestas} de ${resumen.tasa.total.personas} personas` : "Sin personas registradas"),
    f("General", "NPS", noPreg("nps", resumen.nps), resumen.preguntado.nps ? `${resumen.promotores} promotores, ${resumen.pasivos} pasivos, ${resumen.detractores} detractores` : ""),
    f("General", "Satisfacción promedio (1-10)", noPreg("satisfaccion", resumen.satisfaccion)),
    f("General", "% promesa cumplida", noPreg("promesa", resumen.promesa)),
    f("General", "% volvería", noPreg("volver", resumen.volveria)),
    f("General", "% acepta WhatsApp", noPreg("whatsapp", resumen.whatsapp)),
    ...(resumen.resumenAliados ? [f("Aliados y recorridos externos", "En general (resumen)", resumen.resumenAliados.promedio, `${original(resumen.resumenAliados)}${resumen.resumenAliados.respuestas} respuestas`)] : []),
    ...resumen.categorias.flatMap((c) => c.items.map((x) => f(c.nombre, x.item, x.promedio, `${original(x)}${x.respuestas} respuestas${x.aMejorar ? " · a mejorar" : ""}`))),
    ...resumen.favoritas.map((x) => f("Estación favorita", x.estacion, x.total)),
    ...resumen.canales.map((x) => f("Canales", x.canal, x.total)),
    ...resumen.tasa.grupos.map((g) => f("Grupos", g.grupo, g.respuestas, g.personas ? `${g.tasa} % de ${g.personas} personas` : "")),
  ];
}

// Egresos reales desde Excel: plantilla para descargar, lectura del archivo y agrupación en egresos de la reserva.
// Todo pasa en el navegador: el archivo no se sube a ningún lado.
import { CATEGORIAS_EGRESO, areaDeEgreso, esEstimado, parteDelRecibo } from "./margenPorArea";

export const FILAS_PLANTILLA = 300;
const HOJA = "Egresos";
const COLUMNAS = [
  { titulo: "Fecha", ancho: 13 },
  { titulo: "Proveedor", ancho: 24 },
  { titulo: "Producto", ancho: 36 },
  { titulo: "Valor total", ancho: 14 },
  { titulo: "Categoría", ancho: 16 },
  { titulo: "¿Va?", ancho: 10 },
  { titulo: "% si es parte", ancho: 14 },
  { titulo: "Notas", ancho: 30 },
];

const limpio = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const cargarExcelJS = async () => { const m = await import("exceljs"); return m.default || m; };

// ── Plantilla ──
export async function crearPlantilla(reserva) {
  const ExcelJS = await cargarExcelJS();
  const libro = new ExcelJS.Workbook();
  const h = libro.addWorksheet(HOJA, { views: [{ state: "frozen", ySplit: 4 }] });
  h.columns = COLUMNAS.map((c) => ({ width: c.ancho }));
  h.getCell("A1").value = `Egresos de ${reserva.cliente}`;
  h.getCell("A1").font = { bold: true, size: 14 };
  h.getCell("A2").value = `Reserva ${reserva.reserva_id} · ${reserva.fecha_inicio} a ${reserva.fecha_fin} · ${reserva.total_personas} personas`;
  h.getCell("A3").value = "Una fila por producto. El valor es el total de la fila, no el de una unidad. Lo que no marques en ¿Va? no se carga.";
  h.getCell("A3").font = { italic: true, color: { argb: "FF666666" } };
  const titulos = h.getRow(4);
  COLUMNAS.forEach((c, i) => {
    const celda = titulos.getCell(i + 1);
    celda.value = c.titulo;
    celda.font = { bold: true, color: { argb: "FFFFFFFF" } };
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3F6B1F" } };
  });
  for (let f = 5; f < 5 + FILAS_PLANTILLA; f++) {
    h.getCell(`A${f}`).numFmt = "dd/mm/yyyy";
    h.getCell(`D${f}`).numFmt = '"$"#,##0';
    h.getCell(`E${f}`).dataValidation = { type: "list", allowBlank: true, formulae: [`"${CATEGORIAS_EGRESO.join(",")}"`], showErrorMessage: true, errorTitle: "Categoría", error: "Elige una de la lista." };
    h.getCell(`F${f}`).dataValidation = { type: "list", allowBlank: true, formulae: ['"Sí,No,Parte"'], showErrorMessage: true, errorTitle: "¿Va?", error: "Escribe Sí, No o Parte." };
  }

  const a = libro.addWorksheet("Ayuda");
  a.columns = COLUMNAS.map((c) => ({ width: c.ancho }));
  [
    ["Cómo llenarla"],
    ["Sí: todo el valor es de esta reserva. No: es de la casa, del hotel o de otra reserva. Parte: escribe el porcentaje."],
    ["Las compras generales de comida van en cocina. Papel higiénico y lavandería, en alojamiento."],
    ["Si ya la habías subido, corrígela y súbela completa: reemplaza lo anterior."],
    [],
    ["Ejemplos"],
    COLUMNAS.map((c) => c.titulo),
    ["15/01/2027", "Supermercado", "Arroz 5 kg", 20000, "cocina", "Sí", "", ""],
    ["15/01/2027", "Supermercado", "Arveja 10 libras", 25000, "cocina", "Parte", 12, "6 de 50 tamales"],
    ["15/01/2027", "Ferretería", "Cable", 19600, "mantenimiento", "No", "", "Queda para el hotel"],
  ].forEach((f) => a.addRow(f));
  [1, 6, 7].forEach((f) => { a.getRow(f).font = { bold: true }; });

  const d = libro.addWorksheet("datos", { state: "veryHidden" }); // para avisar si se sube a otra reserva
  d.getCell("A1").value = "reserva_id";
  d.getCell("B1").value = reserva.reserva_id;
  return libro.xlsx.writeBuffer();
}

// ── Lectura ──
/** Valor simple de una celda (fórmulas, texto con formato y enlaces incluidos). */
function valorDe(v) {
  if (v == null || v instanceof Date || typeof v !== "object") return v ?? null;
  if (v.error) return null;
  if ("result" in v || "formula" in v || "sharedFormula" in v) return valorDe(v.result);
  if (v.richText) return v.richText.map((t) => t.text).join("");
  return v.text ?? null;
}

export function pesosDe(v) {
  if (typeof v === "number") return Math.round(v);
  const t = String(v ?? "").replace(/[^\d.,-]/g, "").replace(/[.,]\d{1,2}$/, "").replace(/[.,]/g, "");
  return t ? Number(t) : NaN;
}

export function porcentajeDe(v, conFormato = false) {
  if (v == null || v === "") return NaN;
  if (typeof v === "number") return conFormato || v < 1 ? v * 100 : v; // 12 % en Excel llega como 0,12
  return Number(String(v).replace("%", "").replace(",", ".").trim() || NaN);
}

function fechaDe(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const m = String(v ?? "").trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "").trim()) ? String(v).trim() : null;
}

function decision(v) {
  const t = limpio(v);
  if (/^(si|x)\b/.test(t)) return "si";
  if (/^no\b/.test(t)) return "no";
  if (/^parte\b/.test(t)) return "parte";
  return "pendiente";
}

const BUSCAR = {
  fecha: (t) => t === "fecha",
  proveedor: (t) => t === "proveedor",
  producto: (t) => t === "producto" || t === "item",
  valor: (t) => t === "valor total" || t === "total" || t === "valor",
  categoria: (t) => t === "categoria",
  va: (t) => /^¿?va\??$/.test(t),
  pct: (t) => t.startsWith("%"),
  notas: (t) => t === "notas",
};

function encabezados(hoja) {
  for (let f = 1; f <= Math.min(15, hoja.rowCount); f++) {
    const col = {};
    hoja.getRow(f).eachCell((celda, c) => {
      const t = limpio(valorDe(celda.value));
      for (const k of Object.keys(BUSCAR)) if (!col[k] && BUSCAR[k](t)) col[k] = c;
    });
    if (col.producto && col.valor && col.va) return { fila: f, col };
  }
  return null;
}

/**
 * Lee el Excel (la plantilla u otro con columnas Producto, Valor total y ¿Va?).
 * @returns {{ filas: object[], errores: {fila, texto}[], reservaId: string|null, sinCategoria: number }}
 */
export async function leerExcel(contenido) {
  const ExcelJS = await cargarExcelJS();
  const libro = new ExcelJS.Workbook();
  try { await libro.xlsx.load(contenido); } catch { throw new Error("No pude abrir el archivo. Guárdalo como Excel (.xlsx) y súbelo otra vez."); }
  const hojas = libro.worksheets.filter((h) => h.state === "visible" && h.name !== "Ayuda");
  let hoja, enc;
  for (const h of hojas) { enc = encabezados(h); if (enc) { hoja = h; break; } }
  if (!enc) throw new Error("No encontré las columnas Producto, Valor total y ¿Va?. Usa la plantilla de esta reserva.");

  const filas = [];
  const errores = [];
  let sinCategoria = 0;
  for (let f = enc.fila + 1; f <= hoja.rowCount; f++) {
    const fila = hoja.getRow(f);
    const leer = (k) => (enc.col[k] ? valorDe(fila.getCell(enc.col[k]).value) : null);
    const producto = String(leer("producto") ?? "").trim();
    const proveedor = String(leer("proveedor") ?? "").trim();
    const crudo = leer("valor");
    if (/^total$/i.test(producto) && !proveedor) continue;
    if (!producto && !proveedor && (crudo == null || crudo === "")) continue;
    const mal = (texto) => errores.push({ fila: f, texto: `${producto || proveedor || "Sin nombre"}: ${texto}` });
    const va = decision(leer("va"));
    const valor = pesosDe(crudo);
    if (!producto) { mal("falta el producto"); continue; }
    if (!(valor > 0)) { mal("falta el valor"); continue; }
    if (valor < 100) { mal(`el valor quedó en $${valor}. Escríbelo sin puntos: 25000`); continue; }
    let pct = va === "si" ? 100 : 0;
    if (va === "parte") {
      pct = porcentajeDe(leer("pct"), /%/.test(fila.getCell(enc.col.pct || 1).numFmt || ""));
      if (!(pct > 0 && pct <= 100)) { mal("dice Parte, pero falta el porcentaje (1 a 100)"); continue; }
    }
    const escrita = limpio(leer("categoria"));
    let categoria = CATEGORIAS_EGRESO.find((c) => limpio(c) === escrita);
    if (escrita && !categoria) { mal(`la categoría "${leer("categoria")}" no existe`); continue; }
    if (!categoria) { categoria = "cocina"; if (pct > 0) sinCategoria++; }
    filas.push({ fila: f, fecha: fechaDe(leer("fecha")), proveedor: proveedor || "Sin proveedor", producto, valor, categoria, va, pct, carga: parteDelRecibo(valor, pct), notas: String(leer("notas") ?? "").trim() });
  }
  if (!filas.length && !errores.length) throw new Error("El archivo no tiene productos.");
  const oculta = libro.getWorksheet("datos");
  const reservaId = oculta && valorDe(oculta.getCell("A1").value) === "reserva_id" ? String(valorDe(oculta.getCell("B1").value)) : null;
  return { filas, errores, reservaId, sinCategoria };
}

// ── De filas a egresos ──
export function resumenFilas(filas) {
  const suma = (xs, k) => xs.reduce((s, x) => s + x[k], 0);
  const pendientes = filas.filter((f) => f.va === "pendiente");
  const va = suma(filas, "carga");
  const total = suma(filas, "valor");
  const porConfirmar = suma(pendientes, "valor");
  return { total, va, porConfirmar, noVa: total - va - porConfirmar, pendientes };
}

/** Un egreso por recibo (fecha + proveedor) y categoría, solo con lo que va a la reserva. */
export function egresosDeFilas(filas, reserva) {
  const recibo = (f) => `${f.fecha || ""}|${limpio(f.proveedor)}`;
  const totales = {};
  const grupos = new Map();
  for (const f of filas) {
    totales[recibo(f)] = (totales[recibo(f)] || 0) + f.valor;
    if (!f.carga) continue;
    const k = `${recibo(f)}|${f.categoria}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(f);
  }
  return [...grupos.values()].map((g, i) => {
    const [p] = g;
    const valor = g.reduce((s, f) => s + f.carga, 0);
    const total = totales[recibo(p)];
    return {
      egreso_id: `eg-xls-${reserva.reserva_id}-${i + 1}`,
      reserva_id: reserva.reserva_id,
      fecha: p.fecha || reserva.fecha_inicio,
      item: g.length === 1 ? p.producto : `${p.proveedor} (${g.length} productos)`,
      categoria: p.categoria,
      tipo: "operativo",
      valor_cop: valor,
      ...(valor !== total ? { total_recibo: total } : {}),
      tiene_recibo: true,
      proveedor: p.proveedor,
      notas: g.map((f) => f.producto + (f.pct < 100 ? ` (${Number(f.pct.toFixed(1))} %)` : "") + (f.notas ? `: ${f.notas}` : "")).join(", "),
      desde_excel: true,
    };
  });
}

/** Costos calculados de las mismas áreas que trae el Excel: el usuario dice cuáles quedan reemplazados. */
export function calculadosPorReemplazar(nuevos, egresos) {
  const areas = new Set(nuevos.map(areaDeEgreso));
  return egresos.filter((e) => esEstimado(e) && e.valor_cop > 0 && areas.has(areaDeEgreso(e)));
}

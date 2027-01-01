// Cálculos de la caja de la tienda. Funciones puras (sin React ni Supabase) para poder probarlas.

export const METODOS = {
  efectivo: "Efectivo",
  llave: "Llave",
  transferencia: "Transferencia",
};

const n = (v) => Math.max(0, Math.round(Number(v) || 0));

export const totalCarrito = (items) => items.reduce((s, i) => s + n(i.precio) * n(i.cantidad), 0);
export const unidadesCarrito = (items) => items.reduce((s, i) => s + n(i.cantidad), 0);

/** Lo escrito en un campo de valor: vacío = null (falta), si no, un entero desde 0. */
export const numeroONada = (v) => (v === "" || v == null ? null : n(v));

/** true si algún producto quedó sin precio (piezas únicas que se valoran después). */
export const faltaPrecio = (items) => (items || []).some((i) => i.precio == null);

/** Vuelto de una venta en efectivo; null si el billete no alcanza o no se escribió. */
export function vueltoEfectivo(total, recibido) {
  if (recibido === "" || recibido == null) return null;
  const v = n(recibido) - n(total);
  return v < 0 ? null : v;
}

/** Utilidad de una venta; null si algún producto no tiene precio o costo. */
export function utilidadVenta(items) {
  if (items.some((i) => i.costo == null || i.precio == null)) return null;
  return items.reduce((s, i) => s + (n(i.precio) - n(i.costo)) * n(i.cantidad), 0);
}

/** Resumen de una lista de ventas: total, por método de pago y utilidad (solo de las ventas con costo completo). */
export function resumenVentas(ventas) {
  const porMetodo = Object.fromEntries(Object.keys(METODOS).map((k) => [k, 0]));
  let total = 0;
  let utilidad = 0;
  let sinCosto = 0;
  for (const v of ventas) {
    total += n(v.total);
    porMetodo[v.metodo_pago] = (porMetodo[v.metodo_pago] || 0) + n(v.total);
    const u = utilidadVenta(v.items || []);
    if (u == null) sinCosto += 1; else utilidad += u;
  }
  return { total, porMetodo, utilidad, sinCosto, cantidad: ventas.length };
}

/** Campos que cambian en una venta ya registrada al poner los precios: productos, total y vuelto. */
export function aplicarPrecios(venta, items) {
  const total = totalCarrito(items);
  const recibido = venta.recibido ?? null;
  if (recibido == null || faltaPrecio(items)) return { items, total, recibido, vuelto: null };
  const vuelto = vueltoEfectivo(total, recibido);
  return { items, total, recibido: vuelto == null ? null : recibido, vuelto };
}

/** Agrega un producto al carrito (suma 1 si ya estaba con el mismo precio). */
export function agregarAlCarrito(items, p) {
  const i = items.findIndex((x) => x.clave === p.clave && x.precio === p.precio);
  if (i >= 0) return items.map((x, k) => (k === i ? { ...x, cantidad: x.cantidad + 1 } : x));
  return [...items, { ...p, cantidad: 1 }];
}

/** Inicio y fin (ISO) del día local de una fecha "YYYY-MM-DD". */
export function rangoDia(dia) {
  const [a, m, d] = dia.split("-").map(Number);
  return { desde: new Date(a, m - 1, d, 0, 0, 0).toISOString(), hasta: new Date(a, m - 1, d + 1, 0, 0, 0).toISOString() };
}

export const hoyISO = (f = new Date()) => {
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
};

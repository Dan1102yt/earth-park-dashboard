// Caja de la tienda de souvenirs: tocar productos, elegir cómo pagan y registrar la venta.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Minus, Plus, Trash2, Check, Banknote, KeyRound, ArrowLeftRight, ShoppingBag, PackagePlus, Pencil } from "lucide-react";
import { useAuth } from "../../compartido/contexto/AuthContext";
import PageHeader from "../../compartido/componentes/PageHeader";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { cargarProductos, ventasDelRango, guardarVenta, actualizarVenta, ventasSinPrecio, borrarVenta } from "./datos";
import { METODOS, totalCarrito, unidadesCarrito, vueltoEfectivo, resumenVentas, agregarAlCarrito, rangoDia, hoyISO, faltaPrecio, numeroONada } from "./calculoTienda";
import EditarVenta from "./EditarVenta";

const ICONOS = { efectivo: Banknote, llave: KeyRound, transferencia: ArrowLeftRight };
// Atajos de billetes para el efectivo recibido
const BILLETES = [10000, 20000, 50000, 100000];
// 16 px en celular evita el zoom automático al escribir
const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2.5 text-base text-white focus:outline-none focus:border-lime-400/60";

export default function TiendaPage() {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === "admin";
  const [productos, setProductos] = useState([]);
  const [carrito, setCarrito] = useState([]);
  const [metodo, setMetodo] = useState("efectivo");
  const [recibido, setRecibido] = useState("");
  const [nota, setNota] = useState("");
  const [dia, setDia] = useState(hoyISO());
  const [ventas, setVentas] = useState([]);
  const [otro, setOtro] = useState(null); // { nombre, precio } para algo que no está en la lista
  const [editando, setEditando] = useState(null); // venta abierta para poner precios
  const [sinPrecio, setSinPrecio] = useState([]); // ventas de cualquier día con precios pendientes
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const cargarVentas = useCallback(async (d) => {
    try {
      const { desde, hasta } = rangoDia(d);
      setVentas(await ventasDelRango(desde, hasta));
    } catch (e) { setError(e.message); }
  }, []);

  useEffect(() => {
    cargarProductos().then((p) => setProductos(p.filter((x) => x.activo))).catch((e) => setError(e.message));
  }, []);
  // Solo es un recordatorio: si falla, la caja sigue funcionando
  const cargarSinPrecio = useCallback(() => { if (esAdmin) ventasSinPrecio().then(setSinPrecio).catch(() => {}); }, [esAdmin]);
  useEffect(() => { cargarSinPrecio(); }, [cargarSinPrecio]);
  useEffect(() => { cargarVentas(dia); }, [dia, cargarVentas]);

  const total = totalCarrito(carrito);
  const pendiente = faltaPrecio(carrito);
  const vuelto = pendiente ? null : vueltoEfectivo(total, recibido);
  const resumen = useMemo(() => resumenVentas(ventas), [ventas]);

  const tocar = (p) => {
    if (p.precio == null) return;
    setCarrito((c) => agregarAlCarrito(c, { clave: p.id, producto_id: p.id, nombre: p.nombre, precio: p.precio, costo: p.costo }));
  };
  const cantidad = (i, d) => setCarrito((c) => c.map((x, k) => (k === i ? { ...x, cantidad: Math.max(0, x.cantidad + d) } : x)).filter((x) => x.cantidad > 0));
  const precioLinea = (i, v) => setCarrito((c) => c.map((x, k) => (k === i ? { ...x, precio: numeroONada(v) } : x)));
  const agregarOtro = () => {
    const precio = numeroONada(otro.precio); // vacío = se pone después, entrando a la venta
    if (!otro.nombre.trim()) return;
    setCarrito((c) => agregarAlCarrito(c, { clave: `otro-${otro.nombre.trim()}`, producto_id: null, nombre: otro.nombre.trim(), precio, costo: null }));
    setOtro(null);
  };

  const registrar = async () => {
    setError("");
    if (!carrito.length) return;
    if (metodo === "efectivo" && recibido !== "" && !pendiente && vuelto == null) { setError("El efectivo recibido no alcanza para pagar el total."); return; }
    setOcupado(true);
    try {
      // Si registran una venta de otro día (ej. la de un evento pasado), queda a mediodía de ese día
      const fecha = dia === hoyISO() ? new Date().toISOString() : new Date(`${dia}T12:00:00`).toISOString();
      const v = await guardarVenta({
        fecha, total, metodo_pago: metodo, nota: nota.trim() || null, vendedor: usuario?.nombre || usuario?.username || null,
        items: carrito.map(({ producto_id, nombre, cantidad: q, precio, costo }) => ({ producto_id, nombre, cantidad: q, precio, costo })),
        recibido: metodo === "efectivo" && recibido !== "" ? Number(recibido) : null,
        vuelto: metodo === "efectivo" && recibido !== "" ? vuelto : null,
      });
      setVentas((l) => [v, ...l]);
      setCarrito([]); setRecibido(""); setNota("");
      setAviso(pendiente ? "Venta registrada. Falta ponerle precio." : `Venta registrada: ${formatCOP(v.total)}`);
      if (pendiente) cargarSinPrecio();
      setTimeout(() => setAviso(""), 3000);
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  };

  const guardarPrecios = async (venta, cambios) => {
    const v = await actualizarVenta(venta.id, cambios);
    setVentas((l) => l.map((x) => (x.id === v.id ? v : x)));
    setEditando(null);
    cargarSinPrecio();
    setAviso(`Venta actualizada: ${formatCOP(v.total)}`);
    setTimeout(() => setAviso(""), 3000);
  };

  const quitarVenta = async (v) => {
    if (!window.confirm(`¿Borrar la venta de ${formatCOP(v.total)}?`)) return;
    try { await borrarVenta(v.id); setVentas((l) => l.filter((x) => x.id !== v.id)); cargarSinPrecio(); } catch (e) { setError(e.message); }
  };

  return (
    <div className="max-w-5xl mx-auto pb-24">
      <PageHeader title="Tienda" subtitle="Caja de souvenirs: toca el producto, elige cómo pagan y registra." />
      {error && <p className="text-sm text-amber-300 glass-card p-3 mb-4">{error}</p>}
      {aviso && <p className="text-sm text-lime-300 glass-card p-3 mb-4 flex items-center gap-2"><Check className="w-4 h-4" /> {aviso}</p>}
      {sinPrecio.length > 0 && (
        <button onClick={() => { setDia(hoyISO(new Date(sinPrecio[0].fecha))); document.getElementById("ventas-dia")?.scrollIntoView({ behavior: "smooth" }); }}
          className="w-full text-left text-sm text-amber-300 glass-card p-3 mb-4">
          {sinPrecio.length === 1 ? "Hay 1 venta" : `Hay ${sinPrecio.length} ventas`} con productos sin precio. Toca para ver {sinPrecio.length === 1 ? "su día" : "la más antigua"}.
        </button>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Productos */}
        <section className="lg:col-span-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {productos.map((p) => (
              <button key={p.id} onClick={() => tocar(p)} disabled={p.precio == null}
                className="glass-card-hover p-3 text-left min-h-[84px] disabled:opacity-40 active:scale-[0.98] transition">
                <p className="text-white text-sm font-semibold leading-snug">{p.nombre}</p>
                <p className="text-lime-300 font-bold mt-1">{p.precio == null ? "Sin precio" : formatCOP(p.precio)}</p>
              </button>
            ))}
            <button onClick={() => setOtro({ nombre: "", precio: "" })}
              className="glass-card-hover p-3 text-left min-h-[84px] border border-dashed border-emerald-700/60 flex flex-col justify-center">
              <PackagePlus className="w-5 h-5 text-gray-400" />
              <span className="text-sm text-gray-300 mt-1">Otro producto</span>
            </button>
          </div>
          {!productos.length && !error && <p className="text-sm text-gray-400 mt-3">Todavía no hay productos. Corre base-de-datos/11_tienda.sql en Supabase.</p>}
          {otro && (
            <div className="glass-card p-3 mt-3 grid grid-cols-[1fr_120px_auto] gap-2 items-center">
              <p className="col-span-3 text-xs text-gray-400">Si aún no sabes el precio, déjalo vacío y {esAdmin ? "ponlo" : "el administrador lo pone"} después en la venta.</p>
              <input className={campo} placeholder="Producto" value={otro.nombre} onChange={(e) => setOtro({ ...otro, nombre: e.target.value })} />
              <input className={campo} type="number" inputMode="numeric" placeholder="Precio" value={otro.precio} onChange={(e) => setOtro({ ...otro, precio: e.target.value })} />
              <button onClick={agregarOtro} className="btn-primary px-3">Agregar</button>
            </div>
          )}
        </section>

        {/* Cuenta */}
        <aside className="lg:col-span-2 glass-card p-4 space-y-3 lg:sticky lg:top-4 self-start">
          <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide flex items-center gap-2"><ShoppingBag className="w-4 h-4" /> Cuenta</h2>
          {!carrito.length ? <p className="text-sm text-gray-500">Toca un producto para empezar.</p> : (
            <div className="space-y-2">
              {carrito.map((x, i) => (
                <div key={`${x.clave}-${i}`} className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white truncate">{x.nombre}</p>
                    <input type="number" inputMode="numeric" placeholder="Falta precio" value={x.precio ?? ""} onChange={(e) => precioLinea(i, e.target.value)}
                      className="w-24 bg-transparent border-b border-white/15 text-base text-gray-300 focus:outline-none focus:border-lime-400/60" aria-label="Precio unitario" />
                  </div>
                  <button onClick={() => cantidad(i, -1)} className="p-2 rounded-lg bg-white/5" aria-label="Quitar uno"><Minus className="w-4 h-4" /></button>
                  <span className="w-6 text-center text-white font-semibold">{x.cantidad}</span>
                  <button onClick={() => cantidad(i, 1)} className="p-2 rounded-lg bg-white/5" aria-label="Agregar uno"><Plus className="w-4 h-4" /></button>
                  <span className="w-20 text-right text-sm text-gray-200">{x.precio == null ? "—" : formatCOP(x.precio * x.cantidad)}</span>
                </div>
              ))}
              <button onClick={() => setCarrito([])} className="text-xs text-gray-500 hover:text-red-400 flex items-center gap-1"><Trash2 className="w-3 h-3" /> Vaciar</button>
            </div>
          )}

          <div className="border-t border-emerald-900/60 pt-3 flex justify-between items-end">
            <span className="text-gray-400 text-sm">{unidadesCarrito(carrito)} unidades</span>
            <span className="text-3xl font-bold text-lime-300">{formatCOP(total)}</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {Object.entries(METODOS).map(([k, v]) => {
              const Icono = ICONOS[k];
              return (
                <button key={k} onClick={() => setMetodo(k)}
                  className={`flex flex-col items-center gap-1 py-2.5 rounded-xl border text-xs font-semibold ${metodo === k ? "border-lime-400 text-lime-300 bg-lime-400/10" : "border-white/10 text-gray-400"}`}>
                  <Icono className="w-5 h-5" /> {v}
                </button>
              );
            })}
          </div>

          {metodo === "efectivo" && (
            <div className="space-y-2">
              <label className="block text-xs text-gray-400">Con cuánto pagaron (opcional)
                <input type="number" inputMode="numeric" className={`${campo} mt-1`} value={recibido} onChange={(e) => setRecibido(e.target.value)} placeholder="Ej. 100000" />
              </label>
              <div className="flex flex-wrap gap-1.5">
                {BILLETES.map((b) => <button key={b} onClick={() => setRecibido(String(b))} className="text-xs px-2.5 py-1.5 rounded-full border border-white/10 text-gray-300">{formatCOP(b, { short: true })}</button>)}
                {total > 0 && <button onClick={() => setRecibido(String(total))} className="text-xs px-2.5 py-1.5 rounded-full border border-white/10 text-gray-300">Exacto</button>}
              </div>
              {recibido !== "" && !pendiente && (
                <p className={`text-lg font-bold ${vuelto == null ? "text-red-400" : "text-amber-300"}`}>
                  {vuelto == null ? "No alcanza" : `Vuelto: ${formatCOP(vuelto)}`}
                </p>
              )}
            </div>
          )}

          <input className={campo} placeholder="Nota (ej. Plan Bomberos)" value={nota} onChange={(e) => setNota(e.target.value)} />
          <label className="block text-xs text-gray-400">Fecha de la venta
            <input type="date" className={`${campo} mt-1`} value={dia} max={hoyISO()} onChange={(e) => setDia(e.target.value || hoyISO())} />
          </label>

          <button onClick={registrar} disabled={!carrito.length || ocupado}
            className="w-full btn-primary py-3 text-base disabled:opacity-40">{ocupado ? "Guardando…" : "Registrar venta"}</button>
        </aside>
      </div>

      {/* Ventas del día */}
      <section id="ventas-dia" className="mt-6 glass-card p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide">Ventas del {dia === hoyISO() ? "día" : dia}</h2>
          <span className="text-lime-300 font-bold">{formatCOP(resumen.total)}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center mb-3">
          {Object.entries(METODOS).map(([k, v]) => (
            <div key={k} className="rounded-xl bg-black/20 p-2">
              <p className="text-[11px] text-gray-500">{v}</p>
              <p className="text-sm text-gray-200 font-semibold">{formatCOP(resumen.porMetodo[k] || 0)}</p>
            </div>
          ))}
        </div>
        {esAdmin && resumen.cantidad > 0 && (
          <p className="text-xs text-gray-400 mb-3">
            Utilidad: <span className="text-lime-300 font-semibold">{formatCOP(resumen.utilidad)}</span>
            {resumen.sinCosto > 0 && <span className="text-amber-300"> · {resumen.sinCosto} venta(s) con productos sin precio o costo no cuentan</span>}
          </p>
        )}
        {!ventas.length ? <p className="text-sm text-gray-500">Aún no hay ventas este día.</p> : (
          <div className="space-y-2">
            {ventas.map((v) => (
              <div key={v.id} className="flex items-start gap-3 text-sm border-t border-white/5 pt-2">
                <div className="flex-1 min-w-0">
                  <p className="text-gray-200">{(v.items || []).map((i) => `${i.cantidad}× ${i.nombre}`).join(", ")}</p>
                  <p className="text-xs text-gray-500">
                    {new Date(v.fecha).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })} · {METODOS[v.metodo_pago] || v.metodo_pago}
                    {v.recibido ? ` · pagó ${formatCOP(v.recibido)}${v.vuelto == null ? "" : `, vuelto ${formatCOP(v.vuelto)}`}` : ""}{v.nota ? ` · ${v.nota}` : ""}
                  </p>
                  {faltaPrecio(v.items) && <p className="text-xs text-amber-300">Falta precio{esAdmin ? ": toca el lápiz para ponerlo" : ""}</p>}
                </div>
                <span className="text-white font-semibold whitespace-nowrap">{formatCOP(v.total)}</span>
                {esAdmin && <button onClick={() => setEditando(v)} className={`p-1 hover:text-lime-300 ${faltaPrecio(v.items) ? "text-amber-300" : "text-gray-400"}`} aria-label="Poner precios"><Pencil className="w-4 h-4" /></button>}
                {esAdmin && <button onClick={() => quitarVenta(v)} className="p-1 text-gray-600 hover:text-red-400" aria-label="Borrar venta"><Trash2 className="w-4 h-4" /></button>}
              </div>
            ))}
          </div>
        )}
      </section>
      {editando && <EditarVenta venta={editando} onGuardar={guardarPrecios} onCerrar={() => setEditando(null)} />}
    </div>
  );
}

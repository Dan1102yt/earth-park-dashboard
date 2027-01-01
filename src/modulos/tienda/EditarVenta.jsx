// Entrar a una venta ya registrada y poner precio y costo a cada producto.
// Sirve para piezas únicas (ej. una pintura en cerámica): el precio queda solo en esta venta, no en la lista de productos.
import { useState } from "react";
import { createPortal } from "react-dom";
import { X, Check } from "lucide-react";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { aplicarPrecios, faltaPrecio, numeroONada } from "./calculoTienda";

const campo = "w-full bg-black/30 border rounded-xl px-3 py-2.5 text-base text-white text-right focus:outline-none focus:border-lime-400/60";

export default function EditarVenta({ venta, onGuardar, onCerrar }) {
  const [items, setItems] = useState(venta.items || []);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const cambios = aplicarPrecios(venta, items);
  const cambiar = (i, k, v) => setItems((l) => l.map((x, j) => (j === i ? { ...x, [k]: numeroONada(v) } : x)));

  const guardar = async () => {
    setError(""); setOcupado(true);
    try { await onGuardar(venta, cambios); } catch (e) { setError(e.message); setOcupado(false); }
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center" onClick={onCerrar}>
      <div role="dialog" aria-label="Precios de la venta" onClick={(e) => e.stopPropagation()}
        className="glass-card w-full sm:max-w-lg max-h-[100dvh] sm:max-h-[90vh] overflow-y-auto p-5 rounded-b-none sm:rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Precios de la venta</h2>
          <button onClick={onCerrar} className="p-1 text-gray-400" aria-label="Cerrar"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-xs text-gray-400">Escribe el valor de una unidad. Solo cambia esta venta, no la lista de productos.</p>

        {items.map((x, i) => (
          <div key={i} className="border-t border-white/5 pt-3">
            <p className="text-sm text-white">{x.cantidad}× {x.nombre}
              {!x.producto_id && <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-lime-400/10 text-lime-300">Nuevo</span>}
            </p>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {[["precio", "Precio de venta"], ["costo", "Costo"]].map(([k, titulo]) => (
                <label key={k} className="block text-xs text-gray-400">{titulo}
                  <input type="number" min={0} inputMode="numeric" placeholder="falta" value={x[k] ?? ""} onChange={(e) => cambiar(i, k, e.target.value)}
                    aria-label={`${titulo} de ${x.nombre}`} className={`${campo} mt-1 ${x[k] == null ? "border-amber-500/60" : "border-emerald-900/60"}`} />
                </label>
              ))}
            </div>
          </div>
        ))}

        <div className="border-t border-emerald-900/60 pt-3 flex justify-between items-end">
          <span className="text-sm text-gray-400">{faltaPrecio(items) ? "Total (faltan precios)" : "Total"}</span>
          <span className="text-2xl font-bold text-lime-300">{formatCOP(cambios.total)}</span>
        </div>
        {venta.recibido != null && !faltaPrecio(items) && (
          <p className={`text-xs ${cambios.recibido == null ? "text-amber-300" : "text-gray-400"}`}>
            {cambios.recibido == null
              ? `El total supera los ${formatCOP(venta.recibido)} que se anotaron como recibidos. Al guardar se borra ese dato.`
              : `Pagó ${formatCOP(cambios.recibido)}, vuelto ${formatCOP(cambios.vuelto)}`}
          </p>
        )}
        {error && <p className="text-sm text-amber-300">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button onClick={onCerrar} className="btn-secondary text-sm">Cancelar</button>
          <button onClick={guardar} disabled={ocupado} className="btn-primary text-sm flex items-center gap-1.5 disabled:opacity-40"><Check className="w-4 h-4" /> {ocupado ? "Guardando…" : "Guardar"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

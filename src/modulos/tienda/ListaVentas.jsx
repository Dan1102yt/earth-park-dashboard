// Resumen y lista de ventas: los usan la caja (ventas del día) y el historial por semana.
import { Pencil, Trash2 } from "lucide-react";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { METODOS, faltaPrecio, resumenVentas } from "./calculoTienda";

/** Total por método de pago y, para el administrador, la utilidad. */
export function ResumenVentas({ ventas, esAdmin }) {
  const resumen = resumenVentas(ventas);
  return (
    <>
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
    </>
  );
}

export function ListaVentas({ ventas, esAdmin, onEditar, onBorrar }) {
  return (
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
          {esAdmin && <button onClick={() => onEditar(v)} className={`p-1 hover:text-lime-300 ${faltaPrecio(v.items) ? "text-amber-300" : "text-gray-400"}`} aria-label="Poner precios"><Pencil className="w-4 h-4" /></button>}
          {esAdmin && <button onClick={() => onBorrar(v)} className="p-1 text-gray-600 hover:text-red-400" aria-label="Borrar venta"><Trash2 className="w-4 h-4" /></button>}
        </div>
      ))}
    </div>
  );
}

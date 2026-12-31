// Lista de entrega de una habitación para chulear en el celular: check in (entregado) y check out (recibido o falta).
// Cada toque se guarda en la reserva; no hay que imprimir nada.
import { useState } from "react";
import { createPortal } from "react-dom";
import { X, Check, CheckCheck, Plus, Trash2, MessageSquareText, AlertTriangle } from "lucide-react";
import { useAuth } from "../../compartido/contexto/AuthContext";
import { HABITACIONES, nombreHabitacion } from "../../configuracion/habitacionesConfig";
import {
  listaEntrega, marcarItem, marcarTodo, agregarItem, quitarItem, cerrarMomento, reabrirMomento, resumenEntrega, personasEn,
} from "./entrega";

const campo = "bg-black/30 border border-emerald-900/60 rounded-lg px-2 py-1.5 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";
const fechaHora = (iso) => new Date(iso).toLocaleString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function ListaEntrega({ reserva, habitacion, onCambiar, onCerrar }) {
  const { usuario } = useAuth();
  const res = resumenEntrega(reserva, habitacion);
  const [momento, setMomento] = useState(res.checkin ? "checkout" : "checkin");
  const [conNota, setConNota] = useState(null); // ítem con la novedad abierta
  const [otro, setOtro] = useState("");
  const entrada = momento === "checkin";
  const cerrado = entrada ? res.checkin : res.checkout;
  const h = HABITACIONES.habitaciones[habitacion];
  const personas = personasEn((reserva.habitaciones || []).find((x) => x.id === habitacion));
  const marcar = (id, cambio) => onCambiar(marcarItem(reserva, habitacion, id, cambio));
  const agregar = () => { if (otro.trim()) { onCambiar(agregarItem(reserva, habitacion, otro)); setOtro(""); } };
  const grupos = listaEntrega(reserva, habitacion)
    .map((g) => ({ ...g, items: entrada ? g.items : g.items.filter((i) => i.entregado && !i.consumible) }))
    .filter((g) => g.items.length);

  return createPortal(
    <div className="fixed inset-0 z-[70] bg-black/70 flex items-end sm:items-center justify-center" onClick={onCerrar}>
      <div role="dialog" aria-label={`Lista de entrega de ${nombreHabitacion(habitacion)}`} className="glass-card w-full sm:max-w-lg h-[100dvh] sm:h-auto sm:max-h-[90vh] overflow-y-auto rounded-none sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-gray-900 p-4 space-y-3 border-b border-emerald-900/60">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Lista de entrega · {nombreHabitacion(habitacion)}</h2>
              <p className="text-xs text-gray-400">{reserva.cliente} · {personas} {personas === 1 ? "persona" : "personas"} · {h?.camas}</p>
            </div>
            <button onClick={onCerrar} className="p-2 text-gray-400" aria-label="Cerrar"><X className="w-5 h-5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[["checkin", "Check in", `${res.entregados}/${res.total}`], ["checkout", "Check out", `${res.revisados}/${res.porRecibir}`]].map(([id, nombre, avance]) => (
              <button key={id} onClick={() => { setMomento(id); setConNota(null); }} aria-pressed={momento === id}
                className={`rounded-xl border py-2 text-sm font-semibold ${momento === id ? "border-lime-400 bg-lime-400/10 text-lime-300" : "border-emerald-900/60 text-gray-400"}`}>
                {nombre} · {avance}{(id === "checkin" ? res.checkin : res.checkout) ? " ✓" : ""}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 space-y-4">
          {!cerrado && grupos.length > 0 && (
            <button onClick={() => onCambiar(marcarTodo(reserva, habitacion, momento))} className="btn-secondary w-full text-sm flex items-center justify-center gap-2">
              <CheckCheck className="w-4 h-4" /> {entrada ? "Marcar todo como entregado" : "Marcar lo demás como recibido"}
            </button>
          )}
          {!grupos.length && <p className="text-sm text-gray-400">Primero marca en Check in lo que se entregó.</p>}
          {grupos.map((g) => (
            <section key={g.id}>
              <h3 className="text-xs font-bold text-lime-300 uppercase tracking-wide mb-1">{g.nombre}</h3>
              <ul>
                {g.items.map((i) => (
                  <li key={i.id} className="border-b border-emerald-900/40 py-1.5">
                    <div className="flex items-center gap-2">
                      {entrada ? (
                        <button onClick={() => marcar(i.id, { entregado: !i.entregado })} disabled={!!cerrado} role="checkbox" aria-checked={i.entregado} aria-label={`${i.nombre}: entregado`}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left min-h-[44px]">
                          <span className={`w-6 h-6 flex-shrink-0 rounded-md border-2 flex items-center justify-center ${i.entregado ? "bg-emerald-600 border-emerald-600 text-blanco" : "border-gray-500"}`}>{i.entregado && <Check className="w-4 h-4" />}</span>
                          <span className="text-sm text-white">{i.nombre}</span>
                        </button>
                      ) : (
                        <span className="text-sm text-white flex-1 min-w-0">{i.nombre}{i.cantidad ? <span className="text-gray-400"> × {i.cantidad}</span> : null}</span>
                      )}
                      {entrada ? (
                        <input type="number" inputMode="numeric" min={0} value={i.cantidad ?? ""} placeholder="N.º" aria-label={`${i.nombre}: cantidad`} disabled={!!cerrado}
                          onChange={(e) => marcar(i.id, { cantidad: e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                          className={`${campo} !w-16 flex-none text-center`} />
                      ) : (
                        ["recibido", "falta"].map((s) => (
                          <button key={s} onClick={() => marcar(i.id, { salida: i.salida === s ? null : s })} disabled={!!cerrado} aria-pressed={i.salida === s} aria-label={`${i.nombre}: ${s}`}
                            className={`text-xs font-semibold px-3 min-h-[40px] rounded-lg border ${i.salida !== s ? "border-emerald-900/60 text-gray-400" : s === "falta" ? "bg-red-500/20 border-red-500/50 text-red-300" : "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"}`}>
                            {s === "falta" ? "Falta" : "Recibido"}
                          </button>
                        ))
                      )}
                      <button onClick={() => setConNota(conNota === i.id ? null : i.id)} aria-label={`${i.nombre}: novedad`} className={`p-2 ${i.novedad ? "text-amber-300" : "text-gray-500"}`}><MessageSquareText className="w-4 h-4" /></button>
                      {entrada && i.propio && !cerrado && <button onClick={() => onCambiar(quitarItem(reserva, habitacion, i.id))} aria-label={`Quitar ${i.nombre}`} className="p-2 text-gray-500 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                    {conNota === i.id
                      ? <input autoFocus value={i.novedad} onChange={(e) => marcar(i.id, { novedad: e.target.value })} placeholder="Novedad: daño, mancha…" className={`${campo} w-full mt-1`} />
                      : i.novedad && <p className="text-xs text-amber-300 pl-9">{i.novedad}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {entrada && !cerrado && (
            <div className="flex gap-2">
              <input value={otro} onChange={(e) => setOtro(e.target.value)} onKeyDown={(e) => e.key === "Enter" && agregar()} placeholder="Otro ítem…" className={`${campo} flex-1 min-w-0`} />
              <button onClick={agregar} className="btn-secondary text-sm flex items-center gap-1"><Plus className="w-4 h-4" /> Agregar</button>
            </div>
          )}

          {res.faltantes.length > 0 && !entrada && (
            <p className="text-sm text-red-300 flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />Falta: {res.faltantes.map((i) => i.nombre).join(", ")}</p>
          )}
          {cerrado ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3">
              <p className="text-sm text-emerald-300">{entrada ? "Check in" : "Check out"} cerrado · {fechaHora(cerrado.fecha)}{cerrado.por ? ` · ${cerrado.por}` : ""}</p>
              <button onClick={() => onCambiar(reabrirMomento(reserva, habitacion, momento))} className="text-xs text-gray-400 underline p-1">Corregir</button>
            </div>
          ) : (
            <button disabled={entrada ? !res.entregados : !res.porRecibir || res.revisados < res.porRecibir}
              onClick={() => { onCambiar(cerrarMomento(reserva, habitacion, momento, usuario?.nombre || usuario?.username)); onCerrar(); }}
              className="btn-primary w-full text-sm flex items-center justify-center gap-2 disabled:opacity-40">
              <Check className="w-4 h-4" /> {entrada ? "Cerrar check in" : "Cerrar check out"}
            </button>
          )}
          {!entrada && !cerrado && res.porRecibir > 0 && res.revisados < res.porRecibir && <p className="text-xs text-gray-400 text-center">Marca cada ítem como recibido o falta para cerrar.</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

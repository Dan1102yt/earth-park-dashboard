// Hospedaje de una reserva: asignar habitaciones y personas, y abrir la lista de entrega de cada habitación.
// Se usa en el detalle de la reserva y en la pantalla Hospedaje.
import { useState } from "react";
import { BedDouble, Check, ClipboardCheck, Pencil } from "lucide-react";
import { useReservas } from "../../compartido/contexto/ReservasContext";
import { HABITACIONES, nombreHabitacion, nochesEntre } from "../../configuracion/habitacionesConfig";
import AsignarHabitaciones, { repartoSugerido } from "./AsignarHabitaciones";
import ListaEntrega from "./ListaEntrega";
import { personasEn, resumenEntrega } from "./entrega";

export default function HospedajeReserva({ reserva, onCambiar }) {
  const { state } = useReservas();
  const [lista, setLista] = useState(null); // asignación que se está editando
  const [abierta, setAbierta] = useState(null); // habitación con la lista de entrega abierta
  const noches = nochesEntre(reserva.fecha_inicio, reserva.fecha_fin).length;
  if (!noches || reserva.es_historico) return null;
  const asignadas = Array.isArray(reserva.habitaciones) ? reserva.habitaciones : [];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1.5"><BedDouble className="w-3.5 h-3.5" /> Hospedaje · {noches} {noches === 1 ? "noche" : "noches"}</p>
        {!lista && asignadas.length > 0 && <button onClick={() => setLista(asignadas)} className="text-xs text-lime-300 flex items-center gap-1 py-1"><Pencil className="w-3 h-3" /> Cambiar</button>}
      </div>

      {lista ? (
        <div className="space-y-3">
          <AsignarHabitaciones reserva={reserva} lista={lista} onCambiar={setLista} reservas={state.reservas} />
          <div className="flex gap-2 justify-end">
            <button onClick={() => setLista(null)} className="btn-secondary text-sm">Cancelar</button>
            <button onClick={() => { onCambiar({ ...reserva, habitaciones: lista }); setLista(null); }} className="btn-primary text-sm flex items-center gap-1.5"><Check className="w-4 h-4" /> Guardar</button>
          </div>
        </div>
      ) : asignadas.length ? asignadas.map((a) => {
        const s = resumenEntrega(reserva, a.id);
        const personas = personasEn(a);
        return (
          <button key={a.id} onClick={() => setAbierta(a.id)} className="w-full text-left rounded-xl bg-black/20 border border-emerald-900/60 hover:border-emerald-600 p-3 flex items-center gap-3">
            <ClipboardCheck className={`w-5 h-5 flex-shrink-0 ${s.checkout ? "text-emerald-400" : s.checkin ? "text-lime-300" : "text-gray-500"}`} />
            <span className="flex-1 min-w-0">
              <span className="block text-sm text-white font-semibold">{nombreHabitacion(a.id)} · {personas} {personas === 1 ? "persona" : "personas"}</span>
              <span className="block text-[11px] text-gray-400">{HABITACIONES.habitaciones[a.id]?.camas}</span>
              <span className="block text-[11px] text-gray-400">{s.estado}{s.checkin && !s.checkout ? ` · check out ${s.revisados}/${s.porRecibir}` : !s.checkin && s.entregados ? ` · ${s.entregados}/${s.total}` : ""}</span>
              {s.faltantes.length > 0 && <span className="block text-[11px] text-red-300">Falta: {s.faltantes.map((i) => i.nombre).join(", ")}</span>}
            </span>
            <span className="text-xs text-lime-300 flex-shrink-0">Lista</span>
          </button>
        );
      }) : (
        <button onClick={() => setLista(repartoSugerido(reserva, state.reservas))} className="btn-secondary w-full text-sm flex items-center justify-center gap-2"><BedDouble className="w-4 h-4" /> Asignar habitaciones</button>
      )}

      {abierta && <ListaEntrega reserva={reserva} habitacion={abierta} onCambiar={onCambiar} onCerrar={() => setAbierta(null)} />}
    </div>
  );
}

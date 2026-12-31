// Qué habitaciones ocupa una reserva y cuántas personas van en cada una. Se usa en Hospedaje, en el detalle y en "Editar" de la reserva.
import { AlertTriangle, Shuffle, X } from "lucide-react";
import {
  HABITACIONES, listaHabitaciones, nombreHabitacion, nochesEntre, conflictosHabitaciones, revisarAsignacion, repartir,
} from "../../configuracion/habitacionesConfig";

const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";
const ent = (v) => Math.max(0, Math.round(Number(v) || 0));

/** Personas de la reserva que ocupan cama: las que pagan y los menores de 5. */
export function personasDeReserva(r) {
  const total = Number(r.total_personas) || 0;
  const pagan = Math.max(0, Math.min(total, Number(r.personas_alojamiento) || total));
  return { total, pagan, menores5: total - pagan };
}

/** Propuesta automática con las habitaciones libres esas noches. */
export function repartoSugerido(r, reservas) {
  const noches = nochesEntre(r.fecha_inicio, r.fecha_fin).length;
  const ocupadas = conflictosHabitaciones(listaHabitaciones(HABITACIONES, true).map((h) => ({ id: h.id })), r.fecha_inicio, noches, reservas, r.reserva_id).map((c) => c.id);
  return repartir(personasDeReserva(r), HABITACIONES, ocupadas).asignadas;
}

export default function AsignarHabitaciones({ reserva, lista, onCambiar, reservas = [] }) {
  const noches = nochesEntre(reserva.fecha_inicio, reserva.fecha_fin).length;
  const { total, pagan, menores5 } = personasDeReserva(reserva);
  const conMenores = menores5 > 0 || lista.some((a) => a.menores5 > 0);
  const avisos = revisarAsignacion(lista, { pagan, menores5 });
  const conflictos = conflictosHabitaciones(lista, reserva.fecha_inicio, noches, reservas, reserva.reserva_id);
  const libres = listaHabitaciones(HABITACIONES, true).filter((h) => !lista.some((a) => a.id === h.id));
  const asignadas = lista.reduce((s, a) => s + ent(a.pagan) + ent(a.menores5), 0);
  const cambiar = (i, k, v) => onCambiar(lista.map((x, j) => (j === i ? { ...x, [k]: ent(v) } : x)));
  const cols = conMenores ? "grid-cols-[1fr_72px_72px_36px]" : "grid-cols-[1fr_84px_36px]";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-gray-400">{asignadas} de {total} personas con habitación</p>
        <button type="button" onClick={() => onCambiar(repartoSugerido(reserva, reservas))} className="text-xs text-lime-300 flex items-center gap-1 py-1.5"><Shuffle className="w-3.5 h-3.5" /> Repartir solo</button>
      </div>
      {lista.map((a, i) => {
        const h = HABITACIONES.habitaciones[a.id];
        return (
          <div key={a.id} className={`grid ${cols} gap-2 items-end`}>
            <div className="min-w-0 pb-1">
              <p className="text-sm text-gray-200 font-semibold">{nombreHabitacion(a.id)}</p>
              <p className="text-[11px] text-gray-500 leading-tight">{h?.camas} · hasta {h?.capacidad}</p>
            </div>
            <label className="block"><span className="text-[11px] text-gray-400">{conMenores ? "Pagan" : "Personas"}</span>
              <input type="number" inputMode="numeric" min={0} className={campo} value={a.pagan} onChange={(e) => cambiar(i, "pagan", e.target.value)} /></label>
            {conMenores && (
              <label className="block"><span className="text-[11px] text-gray-400">Menores 5</span>
                <input type="number" inputMode="numeric" min={0} className={campo} value={a.menores5} onChange={(e) => cambiar(i, "menores5", e.target.value)} /></label>
            )}
            <button type="button" onClick={() => onCambiar(lista.filter((_, j) => j !== i))} className="p-2 text-gray-400 hover:text-red-400" aria-label={`Quitar ${nombreHabitacion(a.id)}`}><X className="w-4 h-4" /></button>
          </div>
        );
      })}
      {libres.length > 0 && (
        <select className={campo} value="" onChange={(e) => e.target.value && onCambiar([...lista, { id: e.target.value, pagan: 0, menores5: 0 }])}>
          <option value="">Agregar habitación…</option>
          {libres.map((h) => <option key={h.id} value={h.id}>{h.nombre} · {h.camas} · hasta {h.capacidad}</option>)}
        </select>
      )}
      {[...avisos, ...conflictos.map((c) => `${nombreHabitacion(c.id)} ya está ocupada la noche del ${c.noche} por ${c.reserva.cliente}`)].map((x) => (
        <p key={x} className="text-xs text-amber-300 flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />{x}</p>
      ))}
    </div>
  );
}

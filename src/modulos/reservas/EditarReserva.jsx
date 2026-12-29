// "Editar" en el detalle de una reserva: anticipo, cuenta de pago, cenas, canal, teléfono, habitaciones y notas.
// Lo demás (plan, fechas, personas, total) viene de la cotización: se cambia allá y se usa "Actualizar la reserva".
import { useState } from "react";
import { createPortal } from "react-dom";
import { X, Check, AlertTriangle } from "lucide-react";
import { useReservas } from "../../compartido/contexto/ReservasContext";
import { calcularIngresos } from "../../compartido/utilidades/calcularInsumos";
import { CONFIG } from "../../configuracion/config";
import { editarReserva } from "../comercial/aReserva";
import CamposReserva from "./CamposReserva";
import {
  HABITACIONES, listaHabitaciones, nombreHabitacion, nochesEntre, conflictosHabitaciones, revisarAsignacion,
} from "../../configuracion/habitacionesConfig";

const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";
const etiqueta = "text-xs text-gray-400 mb-1 block";
const ent = (v) => Math.max(0, Math.round(Number(v) || 0));

export default function EditarReserva({ reserva, onGuardar, onCerrar }) {
  const { state } = useReservas();
  const total = reserva.es_historico ? null : calcularIngresos(reserva, CONFIG).total;
  const [v, setV] = useState({
    canal: reserva.canal || "",
    anticipo_cop: reserva.anticipo_cop ?? 0,
    cuenta_pago: reserva.cuenta_pago || "",
    n_hamburguesa: reserva.n_hamburguesa ?? 0,
    n_pechuga: reserva.n_pechuga ?? 0,
  });
  const [telefono, setTelefono] = useState(reserva.cliente_telefono || "");
  const [notas, setNotas] = useState(reserva.notas || "");
  const [habs, setHabs] = useState(Array.isArray(reserva.habitaciones) ? reserva.habitaciones : []);

  const noches = nochesEntre(reserva.fecha_inicio, reserva.fecha_fin).length;
  const total_p = Number(reserva.total_personas) || 0;
  const pagan = Math.max(0, Math.min(total_p, Number(reserva.personas_alojamiento) || total_p));
  const avisos = habs.length ? revisarAsignacion(habs, { pagan, menores5: total_p - pagan }) : [];
  const conflictos = conflictosHabitaciones(habs, reserva.fecha_inicio, noches, state.reservas, reserva.reserva_id);
  const libres = listaHabitaciones(HABITACIONES, true).filter((h) => !habs.some((a) => a.id === h.id));

  const guardar = () => {
    onGuardar(editarReserva(reserva, {
      ...v, canal: v.canal || null, cliente_telefono: telefono.trim() || null, notas, habitaciones: habs,
    }, total));
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/70 flex items-end sm:items-center justify-center" onClick={onCerrar}>
      <div className="glass-card w-full sm:max-w-lg max-h-[100dvh] sm:max-h-[90vh] overflow-y-auto p-5 rounded-b-none sm:rounded-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Editar reserva · {reserva.cliente}</h2>
          <button onClick={onCerrar} className="p-1 text-gray-400" aria-label="Cerrar"><X className="w-5 h-5" /></button>
        </div>

        <CamposReserva valores={v} onCambiar={setV} pedirCanal total={total} personas={total_p} />

        <label className="block"><span className={etiqueta}>WhatsApp del cliente</span>
          <input className={campo} inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="Para la postvisita" /></label>

        {noches > 0 && (
          <div>
            <span className={etiqueta}>Habitaciones ({noches} {noches === 1 ? "noche" : "noches"})</span>
            <div className="space-y-2">
              {habs.map((a, i) => (
                <div key={a.id} className="grid grid-cols-[1fr_76px_76px_36px] gap-2 items-end">
                  <p className="text-sm text-gray-200 pb-2.5">{nombreHabitacion(a.id)}</p>
                  <label className="block"><span className="text-[11px] text-gray-400">Pagan</span>
                    <input type="number" min={0} className={campo} value={a.pagan} onChange={(e) => setHabs(habs.map((x, j) => (j === i ? { ...x, pagan: ent(e.target.value) } : x)))} /></label>
                  <label className="block"><span className="text-[11px] text-gray-400">Menores 5</span>
                    <input type="number" min={0} className={campo} value={a.menores5} onChange={(e) => setHabs(habs.map((x, j) => (j === i ? { ...x, menores5: ent(e.target.value) } : x)))} /></label>
                  <button onClick={() => setHabs(habs.filter((_, j) => j !== i))} className="p-2 text-gray-400 hover:text-red-400" aria-label="Quitar"><X className="w-4 h-4" /></button>
                </div>
              ))}
              {libres.length > 0 && (
                <select className={campo} value="" onChange={(e) => e.target.value && setHabs([...habs, { id: e.target.value, pagan: 0, menores5: 0 }])}>
                  <option value="">Agregar habitación…</option>
                  {libres.map((h) => <option key={h.id} value={h.id}>{h.nombre} · hasta {h.capacidad}</option>)}
                </select>
              )}
              {[...avisos, ...conflictos.map((c) => `${nombreHabitacion(c.id)} ya está ocupada la noche del ${c.noche} por ${c.reserva.cliente}`)].map((x) => (
                <p key={x} className="text-xs text-amber-300 flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />{x}</p>
              ))}
            </div>
          </div>
        )}

        <label className="block"><span className={etiqueta}>Notas</span>
          <textarea rows={3} className={campo} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>

        {reserva.cotizacion_numero && (
          <p className="text-[11px] text-gray-500">Plan, fechas, personas y total vienen de la cotización N° {reserva.cotizacion_numero}: cámbialos allá y usa "Actualizar la reserva".</p>
        )}
        <div className="flex gap-2 justify-end">
          <button onClick={onCerrar} className="btn-secondary text-sm">Cancelar</button>
          <button onClick={guardar} className="btn-primary text-sm flex items-center gap-1.5"><Check className="w-4 h-4" /> Guardar</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

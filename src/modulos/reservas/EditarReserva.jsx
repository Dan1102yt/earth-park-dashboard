// "Editar" en el detalle de una reserva: anticipo, cuenta de pago, cenas, canal, teléfono, habitaciones y notas.
// Lo demás (plan, fechas, personas, total) viene de la cotización: se cambia allá y se usa "Actualizar la reserva".
import { useState } from "react";
import { createPortal } from "react-dom";
import { X, Check } from "lucide-react";
import { useReservas } from "../../compartido/contexto/ReservasContext";
import { calcularIngresos } from "../../compartido/utilidades/calcularInsumos";
import { CONFIG } from "../../configuracion/config";
import { editarReserva } from "../comercial/aReserva";
import CamposReserva from "./CamposReserva";
import { nochesEntre } from "../../configuracion/habitacionesConfig";
import AsignarHabitaciones from "../hospedaje/AsignarHabitaciones";

const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";
const etiqueta = "text-xs text-gray-400 mb-1 block";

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
            <AsignarHabitaciones reserva={reserva} lista={habs} onCambiar={setHabs} reservas={state.reservas} />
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

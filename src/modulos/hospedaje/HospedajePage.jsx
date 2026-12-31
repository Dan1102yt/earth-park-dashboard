// Hospedaje: ocupación de las 5 habitaciones por fecha (sale de las reservas), reservas sin habitación y simulador.
// Las habitaciones, su capacidad y su tarifa vienen de habitacionesConfig.js (editables en Precios → Habitaciones).
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Building2, Users, UserX, DollarSign, BedDouble, AlertTriangle, Hotel, CalendarDays } from "lucide-react";

import { useReservas } from "../../compartido/contexto/ReservasContext";
import { usePrecios } from "../../compartido/contexto/PreciosContext";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { calcularHospedaje } from "../../compartido/utilidades/calcularHospedaje";
import {
  HABITACIONES, listaHabitaciones, capacidadTotal, ocupacionPorFecha, nochesEntre, sumarDias,
} from "../../configuracion/habitacionesConfig";
import MetricCard from "../../compartido/componentes/MetricCard";
import PageHeader from "../../compartido/componentes/PageHeader";
import HospedajeReserva from "./HospedajeReserva";

// La tarifa antigua de esta pantalla vivía en el navegador; ahora sale de Precios → Habitaciones.
const CLAVE_TARIFA_ANTIGUA = "earthpark_tarifa_alojamiento";

const hoyColombia = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const etiquetaDia = (iso) => {
  const f = new Date(`${iso}T12:00:00Z`);
  return `${DIAS_CORTOS[f.getUTCDay()]} ${f.getUTCDate()}`;
};
const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";

/** Reservas con noches que están en curso, por llegar o que salieron ayer (para cerrar el check out). */
export const reservasConHospedaje = (reservas, hoy) => reservas
  .filter((r) => !r.es_historico && r.fecha_fin && r.fecha_fin > r.fecha_inicio && r.fecha_fin >= sumarDias(hoy, -1))
  .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
const sinHabitacion = (r) => !(Array.isArray(r.habitaciones) && r.habitaciones.length);

export default function HospedajePage() {
  const { state, dispatch } = useReservas();
  usePrecios(); // vuelve a dibujar si cambian las habitaciones en Precios
  const reservas = state.reservas || [];
  const [searchParams] = useSearchParams();
  const hoy = hoyColombia();

  useEffect(() => { try { localStorage.removeItem(CLAVE_TARIFA_ANTIGUA); } catch { /* sin almacenamiento */ } }, []);

  // ── Ocupación por fecha ──
  const [desde, setDesde] = useState(hoy);
  const dias = useMemo(() => nochesEntre(desde, sumarDias(desde, 14)), [desde]);
  const ocupacion = useMemo(() => ocupacionPorFecha(reservas), [reservas]);
  const habitaciones = listaHabitaciones(HABITACIONES, true);

  // ── Reservas con hospedaje: habitaciones, personas y lista de entrega ──
  const conHospedaje = useMemo(() => reservasConHospedaje(reservas, hoy), [reservas, hoy]);
  const pendientes = conHospedaje.filter(sinHabitacion).length;

  // ── Simulador ──
  const [selectedId, setSelectedId] = useState(searchParams.get("reserva_id") || "");
  const elegida = reservas.find((r) => r.reserva_id === selectedId);
  const [personas, setPersonas] = useState(elegida?.total_personas || 2);
  useEffect(() => { if (elegida?.total_personas) setPersonas(elegida.total_personas); }, [elegida]);
  const capacidad = capacidadTotal();
  const maximo = Math.max(capacidad + 5, personas);
  const hospedaje = useMemo(() => calcularHospedaje(personas), [personas]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
      <PageHeader title="Hospedaje" subtitle={`${habitaciones.length} habitaciones · capacidad ${capacidad} personas`} />

      {/* Ocupación por fecha */}
      <section className="glass-card p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-2"><CalendarDays className="w-4 h-4" /> Ocupación por noche</h3>
          <label className="flex items-center gap-2 text-xs text-gray-400">Desde
            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value || hoy)} className={`${campo} !w-auto`} />
          </label>
        </div>
        <div className="overflow-x-auto -mx-1">
          <table className="text-xs border-separate border-spacing-1 min-w-full">
            <thead>
              <tr>
                <th className="text-left text-gray-400 font-medium sticky left-0 bg-gray-900 z-10 pr-2">Habitación</th>
                {dias.map((d) => <th key={d} className={`font-medium px-1 whitespace-nowrap ${d === hoy ? "text-lime-300" : "text-gray-400"}`}>{etiquetaDia(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              {habitaciones.map((h) => (
                <tr key={h.id}>
                  <td className="text-gray-200 font-semibold whitespace-nowrap sticky left-0 bg-gray-900 z-10 pr-2">{h.nombre} <span className="text-gray-500 font-normal">({h.capacidad})</span></td>
                  {dias.map((d) => {
                    const r = ocupacion[d]?.[h.id];
                    const a = r?.habitaciones?.find((x) => x.id === h.id);
                    return (
                      <td key={d} title={r ? `${r.cliente} · ${(a?.pagan || 0) + (a?.menores5 || 0)} personas` : "Libre"}
                        className={`h-9 min-w-[3.25rem] rounded-md text-center px-1 ${r ? "bg-emerald-500/25 text-emerald-200" : "bg-white/[0.03] text-gray-600"}`}>
                        {r ? <span className="block truncate max-w-[5rem]">{String(r.cliente || "").split(" ")[0]}</span> : "·"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reservas con hospedaje */}
      <section className="glass-card p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-2 mb-1"><BedDouble className="w-4 h-4" /> Reservas con hospedaje ({conHospedaje.length})</h3>
        <p className="text-xs text-gray-400 mb-3">{pendientes ? `${pendientes} sin habitación. ` : ""}Asigna las habitaciones y toca cada una para chulear su lista de entrega.</p>
        {!conHospedaje.length ? (
          <p className="text-sm text-gray-500">No hay reservas con noche de hoy en adelante.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3 items-start">
            {conHospedaje.map((r) => (
              <div key={r.reserva_id} className="rounded-xl border border-emerald-900/60 p-3 space-y-3 min-w-0">
                <div>
                  <p className="text-sm text-white font-semibold truncate">{r.cliente}</p>
                  <p className="text-xs text-gray-400">{r.fecha_inicio} → {r.fecha_fin} · {r.total_personas} personas</p>
                </div>
                <HospedajeReserva reserva={r} onCambiar={(n) => dispatch({ type: "UPDATE_RESERVA", payload: n })} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Camas de cada habitación */}
      <section className="glass-card p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-2 mb-3"><Hotel className="w-4 h-4" /> Habitaciones y camas</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {habitaciones.map((h) => (
            <div key={h.id} className="rounded-xl border border-emerald-900/60 bg-black/10 p-3">
              <p className="text-sm font-semibold text-white">{h.nombre}</p>
              <p className="text-xs text-gray-300 mt-1">{h.camas}</p>
              <p className="text-xs text-gray-500 mt-1">Hasta {h.capacidad} personas</p>
            </div>
          ))}
        </div>
      </section>

      {/* Simulador */}
      <section className="glass-card p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-2"><Users className="w-4 h-4" /> Simulador de ocupación</h3>
          <label className="block w-full sm:w-72"><span className="text-xs text-gray-400 block mb-1">Cargar desde reserva</span>
            <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className={campo}>
              <option value="">— Simular manualmente —</option>
              {reservas.map((r) => <option key={r.reserva_id} value={r.reserva_id}>{r.cliente} · {r.fecha_inicio} ({r.total_personas} pers.)</option>)}
            </select>
          </label>
        </div>
        <div className="text-center">
          <span className="text-5xl font-display font-bold text-emerald-400 tabular-nums leading-none">{personas}</span>
          <p className="text-sm text-gray-400 mt-1">{personas === 1 ? "persona" : "personas"}</p>
        </div>
        <input type="range" min={1} max={maximo} value={personas} onChange={(e) => setPersonas(Number(e.target.value))}
          className="w-full max-w-md mx-auto block mt-4 accent-lime-500" aria-label="Personas" />
        <div className="flex justify-between text-xs text-gray-500 mt-1 max-w-md mx-auto"><span>1</span><span>{capacidad} (capacidad)</span><span>{maximo}</span></div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <MetricCard label="Capacidad" value={capacidad} sub="suma de las habitaciones" icon={Building2} colorVariant="sky" />
          <MetricCard label="Personas adentro" value={hospedaje.personas_internas} sub={`de ${capacidad}`} icon={Users} colorVariant="earth" />
          <MetricCard label="Personas afuera" value={hospedaje.personas_externas} sub={hospedaje.personas_externas ? "hospedaje externo" : "todas cubiertas"} icon={UserX} colorVariant={hospedaje.personas_externas ? "danger" : "earth"} />
          <MetricCard label="Una noche" value={formatCOP(hospedaje.ingreso_alojamiento)} sub="tarifa por habitación" icon={DollarSign} colorVariant="bark" />
        </div>

        <h4 className="text-xs text-gray-400 uppercase tracking-wider mt-5 mb-2 flex items-center gap-2"><Hotel className="w-4 h-4" /> Distribución</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {hospedaje.habitaciones.map((h) => (
            <div key={h.id} className={`rounded-xl border p-3 ${h.ocupadas ? "border-emerald-500/40 bg-emerald-500/10" : "border-white/10 bg-black/10"}`}>
              <div className="flex justify-between items-baseline">
                <p className="text-sm font-semibold text-white">{h.nombre}</p>
                <span className="text-xs text-gray-400">{h.ocupadas}/{h.capacidad}</span>
              </div>
              <p className="text-[11px] text-gray-500">{h.camas}</p>
              <div className="flex gap-1 mt-2">
                {Array.from({ length: h.capacidad }, (_, i) => (
                  <span key={i} className={`h-2 flex-1 rounded-full ${i < h.ocupadas ? "bg-emerald-400" : "bg-white/10"}`} />
                ))}
              </div>
              {h.ocupadas > 0 && <p className="text-xs text-lime-300 mt-1.5">{formatCOP(h.precio_noche)} la noche</p>}
            </div>
          ))}
        </div>
        {hospedaje.alerta_externos.activa && (
          <p className="mt-4 text-sm text-red-300 flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />{hospedaje.alerta_externos.mensaje}</p>
        )}
      </section>
    </div>
  );
}

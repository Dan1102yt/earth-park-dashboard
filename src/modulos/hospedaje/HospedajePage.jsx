// Hospedaje: ocupación de las 5 habitaciones por fecha (sale de las reservas), reservas sin habitación y simulador.
// Las habitaciones, su capacidad y su tarifa vienen de habitacionesConfig.js (editables en Precios → Habitaciones).
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Building2, Users, UserX, DollarSign, BedDouble, AlertTriangle, Hotel, CalendarDays, Shuffle, Check, X } from "lucide-react";

import { useReservas } from "../../compartido/contexto/ReservasContext";
import { usePrecios } from "../../compartido/contexto/PreciosContext";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { calcularHospedaje } from "../../compartido/utilidades/calcularHospedaje";
import {
  HABITACIONES, listaHabitaciones, capacidadTotal, ocupacionPorFecha, nochesEntre, sumarDias, repartir,
  conflictosHabitaciones, revisarAsignacion, nombreHabitacion,
} from "../../configuracion/habitacionesConfig";
import MetricCard from "../../compartido/componentes/MetricCard";
import PageHeader from "../../compartido/componentes/PageHeader";

// La tarifa antigua de esta pantalla vivía en el navegador; ahora sale de Precios → Habitaciones.
const CLAVE_TARIFA_ANTIGUA = "earthpark_tarifa_alojamiento";

const hoyColombia = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const etiquetaDia = (iso) => {
  const f = new Date(`${iso}T12:00:00Z`);
  return `${DIAS_CORTOS[f.getUTCDay()]} ${f.getUTCDate()}`;
};
const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";

/** Reservas con noches que todavía no tienen habitación (de hoy en adelante). */
export const reservasSinAsignar = (reservas, hoy) => reservas.filter((r) =>
  !r.es_historico && r.fecha_fin && r.fecha_fin > r.fecha_inicio && r.fecha_fin >= hoy && !(Array.isArray(r.habitaciones) && r.habitaciones.length));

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

  // ── Sin asignar ──
  const sinAsignar = useMemo(() => reservasSinAsignar(reservas, hoy).sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio)), [reservas, hoy]);
  const [asignando, setAsignando] = useState(null); // { reserva, lista }

  // ── Simulador ──
  const [selectedId, setSelectedId] = useState(searchParams.get("reserva_id") || "");
  const elegida = reservas.find((r) => r.reserva_id === selectedId);
  const [personas, setPersonas] = useState(elegida?.total_personas || 2);
  useEffect(() => { if (elegida?.total_personas) setPersonas(elegida.total_personas); }, [elegida]);
  const capacidad = capacidadTotal();
  const maximo = Math.max(capacidad + 5, personas);
  const hospedaje = useMemo(() => calcularHospedaje(personas), [personas]);

  const abrirAsignar = (r) => {
    const noches = nochesEntre(r.fecha_inicio, r.fecha_fin).length;
    const ocupadas = conflictosHabitaciones(habitaciones.map((h) => ({ id: h.id })), r.fecha_inicio, noches, reservas, r.reserva_id).map((c) => c.id);
    const total = Number(r.total_personas) || 0;
    const pagan = Math.max(0, Math.min(total, Number(r.personas_alojamiento) || total));
    setAsignando({ reserva: r, lista: repartir({ pagan, menores5: total - pagan }, HABITACIONES, ocupadas).asignadas });
  };
  const guardarAsignacion = () => {
    const r = { ...asignando.reserva, habitaciones: asignando.lista.filter((h) => h.id) };
    dispatch({ type: "UPDATE_RESERVA", payload: r });
    setAsignando(null);
  };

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

      {/* Sin asignar */}
      <section className="glass-card p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider flex items-center gap-2 mb-3"><BedDouble className="w-4 h-4" /> Sin asignar ({sinAsignar.length})</h3>
        {!sinAsignar.length ? (
          <p className="text-sm text-gray-500">Todas las reservas con noche tienen habitación.</p>
        ) : (
          <div className="space-y-2">
            {sinAsignar.map((r) => (
              <div key={r.reserva_id} className="rounded-xl bg-black/20 border border-emerald-900/60 p-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <p className="text-sm text-white font-semibold truncate">{r.cliente}</p>
                    <p className="text-xs text-gray-400">{r.fecha_inicio} → {r.fecha_fin} · {r.total_personas} personas · {r.plan}</p>
                  </div>
                  {asignando?.reserva.reserva_id !== r.reserva_id && (
                    <button onClick={() => abrirAsignar(r)} className="btn-secondary text-sm flex items-center gap-1.5"><Shuffle className="w-4 h-4" /> Asignar</button>
                  )}
                </div>
                {asignando?.reserva.reserva_id === r.reserva_id && (
                  <Asignacion asignando={asignando} setAsignando={setAsignando} reservas={reservas} onGuardar={guardarAsignacion} />
                )}
              </div>
            ))}
          </div>
        )}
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

function Asignacion({ asignando, setAsignando, reservas, onGuardar }) {
  const { reserva, lista } = asignando;
  const noches = nochesEntre(reserva.fecha_inicio, reserva.fecha_fin).length;
  const total = Number(reserva.total_personas) || 0;
  const pagan = Math.max(0, Math.min(total, Number(reserva.personas_alojamiento) || total));
  const avisos = revisarAsignacion(lista, { pagan, menores5: total - pagan });
  const conflictos = conflictosHabitaciones(lista, reserva.fecha_inicio, noches, reservas, reserva.reserva_id);
  const poner = (l) => setAsignando({ ...asignando, lista: l });
  const libres = listaHabitaciones(HABITACIONES, true).filter((h) => !lista.some((a) => a.id === h.id));
  return (
    <div className="mt-3 space-y-2">
      {lista.map((a, i) => (
        <div key={a.id} className="grid grid-cols-[1fr_80px_80px_36px] gap-2 items-end">
          <p className="text-sm text-gray-200 pb-2">{nombreHabitacion(a.id)}</p>
          <label className="block"><span className="text-[11px] text-gray-400">Pagan</span>
            <input type="number" min={0} className={campo} value={a.pagan} onChange={(e) => poner(lista.map((x, j) => (j === i ? { ...x, pagan: Math.max(0, Number(e.target.value) || 0) } : x)))} /></label>
          <label className="block"><span className="text-[11px] text-gray-400">Menores 5</span>
            <input type="number" min={0} className={campo} value={a.menores5} onChange={(e) => poner(lista.map((x, j) => (j === i ? { ...x, menores5: Math.max(0, Number(e.target.value) || 0) } : x)))} /></label>
          <button onClick={() => poner(lista.filter((_, j) => j !== i))} className="p-2 text-gray-400 hover:text-red-400" aria-label="Quitar"><X className="w-4 h-4" /></button>
        </div>
      ))}
      {libres.length > 0 && (
        <select className={campo} value="" onChange={(e) => e.target.value && poner([...lista, { id: e.target.value, pagan: 0, menores5: 0 }])}>
          <option value="">Agregar habitación…</option>
          {libres.map((h) => <option key={h.id} value={h.id}>{h.nombre} · hasta {h.capacidad}</option>)}
        </select>
      )}
      {[...avisos, ...conflictos.map((c) => `${nombreHabitacion(c.id)} ya está ocupada la noche del ${c.noche} por ${c.reserva.cliente}`)].map((x) => (
        <p key={x} className="text-xs text-amber-300 flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />{x}</p>
      ))}
      <div className="flex gap-2 justify-end">
        <button onClick={() => setAsignando(null)} className="btn-secondary text-sm">Cancelar</button>
        <button onClick={onGuardar} disabled={!lista.length} className="btn-primary text-sm flex items-center gap-1.5 disabled:opacity-40"><Check className="w-4 h-4" /> Guardar</button>
      </div>
    </div>
  );
}

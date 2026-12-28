// Habitaciones de una cotización: cuáles se usan y cuántas personas van en cada una.
// En Noche con desayuno suman al total; en 2D1N y 3D2N solo se asignan (el hospedaje ya está en el plan).
import { BedDouble, Shuffle, Trash2, Plus, AlertTriangle } from "lucide-react";
import { usePrecios } from "../../compartido/contexto/PreciosContext";
import {
  HABITACIONES, listaHabitaciones, precioNoche, repartir, revisarAsignacion, conflictosHabitaciones, capacidadTotal, nombreHabitacion,
} from "../../configuracion/habitacionesConfig";
import { pesos, personasQuePagan } from "./calculo";

const n = (v) => Math.max(0, Math.round(Number(v) || 0));

export default function SeccionHabitaciones({ cot, soloHospedaje, noches, reservas = [], reservaPropia, onCambiar, campo, etiqueta }) {
  usePrecios(); // se vuelve a dibujar cuando cambian las tarifas en Precios
  const asignadas = Array.isArray(cot.habitaciones) ? cot.habitaciones : [];
  const pagan = personasQuePagan(cot);
  const menores5 = n(cot.menores5);
  const todas = listaHabitaciones(HABITACIONES, true);
  const libres = todas.filter((h) => !asignadas.some((a) => a.id === h.id));
  const conflictos = conflictosHabitaciones(asignadas, cot.llegada, noches, reservas, reservaPropia);
  const avisos = revisarAsignacion(asignadas, { pagan, menores5 });
  const ocupadasEsasNoches = conflictosHabitaciones(todas.map((h) => ({ id: h.id })), cot.llegada, noches, reservas, reservaPropia).map((c) => c.id);

  const poner = (lista) => onCambiar(lista);
  const cambiarUna = (i, k, v) => poner(asignadas.map((a, j) => (j === i ? { ...a, [k]: n(v) } : a)));
  const quitar = (i) => poner(asignadas.filter((_, j) => j !== i));
  const agregar = (id) => id && poner([...asignadas, { id, pagan: 0, menores5: 0 }]);
  const automatico = () => {
    const { asignadas: nuevas } = repartir({ pagan, menores5 }, HABITACIONES, ocupadasEsasNoches);
    poner(nuevas);
  };

  return (
    <section className="glass-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide flex items-center gap-2"><BedDouble className="w-4 h-4" /> Habitaciones</h2>
        <button onClick={automatico} className="btn-secondary text-sm flex items-center gap-1.5"><Shuffle className="w-4 h-4" /> Repartir automáticamente</button>
      </div>
      <p className="text-xs text-gray-400 mb-3">
        {soloHospedaje
          ? "Cada habitación se cobra por noche con desayuno: tarifa de pareja + personas adicionales."
          : "En este plan el hospedaje ya está incluido: aquí solo eliges dónde duerme cada quien (no cambia el total)."}
        {" "}Capacidad total: {capacidadTotal()} personas.
      </p>

      <div className="space-y-2">
        {asignadas.map((a, i) => {
          const h = HABITACIONES.habitaciones[a.id];
          const p = precioNoche(a);
          return (
            <div key={`${a.id}-${i}`} className="rounded-xl bg-black/20 border border-emerald-900/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{nombreHabitacion(a.id)} <span className="text-xs text-gray-400 font-normal">· hasta {h?.capacidad ?? "?"} · {h?.camas}</span></p>
                  {soloHospedaje && (
                    <p className="text-xs text-gray-400">
                      {pesos(p.precio)} la noche{p.adicionales ? ` (incluye ${p.adicionales} adicional${p.adicionales > 1 ? "es" : ""})` : ""} × {noches} = <b className="text-lime-300">{pesos(p.precio * noches)}</b>
                    </p>
                  )}
                </div>
                <button onClick={() => quitar(i)} className="p-1.5 text-gray-400 hover:text-red-400" aria-label="Quitar habitación"><Trash2 className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <label className="block"><span className={etiqueta}>Pagan</span>
                  <input type="number" inputMode="numeric" min={0} className={campo} value={a.pagan} onChange={(e) => cambiarUna(i, "pagan", e.target.value)} /></label>
                <label className="block"><span className={etiqueta}>Menores de 5</span>
                  <input type="number" inputMode="numeric" min={0} className={campo} value={a.menores5} onChange={(e) => cambiarUna(i, "menores5", e.target.value)} /></label>
              </div>
              {p.error && <p className="text-xs text-red-400 mt-1">{p.error}</p>}
            </div>
          );
        })}
      </div>

      {libres.length > 0 && (
        <div className="flex items-center gap-2 mt-2">
          <Plus className="w-4 h-4 text-gray-400 flex-shrink-0" />
          <select className={`${campo} !py-2 text-gray-300`} value="" onChange={(e) => agregar(e.target.value)}>
            <option value="">Agregar habitación…</option>
            {libres.map((h) => (
              <option key={h.id} value={h.id}>
                {h.nombre} · hasta {h.capacidad}{ocupadasEsasNoches.includes(h.id) ? " · ocupada esas noches" : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {(avisos.length > 0 || conflictos.length > 0 || (soloHospedaje && !asignadas.length)) && (
        <div className="mt-3 space-y-1">
          {soloHospedaje && !asignadas.length && <Aviso>Elige al menos una habitación: en este plan el total sale de las habitaciones.</Aviso>}
          {avisos.filter((x) => !/no existe/.test(x)).map((x) => <Aviso key={x}>{x}</Aviso>)}
          {conflictos.map((c) => (
            <Aviso key={c.id}>{nombreHabitacion(c.id)} ya está ocupada la noche del {c.noche} por {c.reserva.cliente || c.reserva.reserva_id}.</Aviso>
          ))}
        </div>
      )}
    </section>
  );
}

const Aviso = ({ children }) => (
  <p className="text-xs text-amber-300 flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />{children}</p>
);

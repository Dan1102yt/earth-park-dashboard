// Detalle de la reserva → "Margen por área": qué vendió, qué costó y qué dejó cada área.
import { useEffect, useMemo, useState } from "react";
import { Scale, Pencil, Trophy } from "lucide-react";
import { supabase } from "../../compartido/lib/supabaseClient";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { calcularIngresos } from "../../compartido/utilidades/calcularInsumos";
import { CONFIG } from "../../configuracion/config";
import { cargarCatalogo } from "../comercial/datos";
import { AREAS, compararAreas, limpiarAreas, ventasPorArea } from "./margenPorArea";

const pct = (v) => (v == null ? "—" : `${(v * 100).toFixed(0)} %`);
const AREAS_VENTA = AREAS.filter((a) => a.id !== "general");

const ORIGEN = {
  manual: "Venta por área escrita por ti.",
  cotizacion: "Venta por área según los precios de la cotización.",
  estimado: "Venta por área estimada: el PDF trae un solo valor y se repartió con los precios del catálogo y las habitaciones.",
};

const colorMargen = (m) => {
  if (m == null) return "text-gray-500";
  if (m >= CONFIG.benchmarks.margen_minimo_pct) return "text-emerald-400";
  return m >= CONFIG.benchmarks.margen_alerta_pct ? "text-amber-400" : "text-red-400";
};

export default function MargenPorArea({ reserva, egresos, onCambiar }) {
  const [datos, setDatos] = useState({ cargando: !!reserva.cotizacion_id, cot: null, catalogo: [], error: "" });
  const [borrador, setBorrador] = useState(null); // edición de la venta por área

  useEffect(() => {
    if (!reserva.cotizacion_id) return undefined;
    let vigente = true;
    (async () => {
      try {
        if (!supabase) throw new Error("Supabase no está configurado");
        const [{ data: cot, error }, catalogo] = await Promise.all([
          supabase.from("cotizaciones").select("*").eq("id", reserva.cotizacion_id).single(),
          cargarCatalogo(),
        ]);
        if (error || !cot) throw new Error("No encontré la cotización de esta reserva.");
        if (vigente) setDatos({ cargando: false, cot, catalogo, error: "" });
      } catch (e) {
        if (vigente) setDatos({ cargando: false, cot: null, catalogo: [], error: e.message });
      }
    })();
    return () => { vigente = false; };
  }, [reserva.cotizacion_id]);

  const desglose = reserva.es_historico ? null : calcularIngresos(reserva, CONFIG);
  const total = Math.round((reserva.es_historico ? reserva.ingreso_total : desglose.total) || 0);
  const ventas = useMemo(() => ventasPorArea({ reserva, total, cot: datos.cot, catalogo: datos.catalogo, desglose }), [reserva, total, datos]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useMemo(() => compararAreas(ventas.porArea, egresos), [ventas, egresos]);

  if (datos.cargando) return <div className="border-t border-gray-800/50 pt-4 text-xs text-gray-500">Calculando margen por área…</div>;

  const nombre = (id) => AREAS.find((a) => a.id === id)?.nombre;
  const fila = (id) => r.filas.find((f) => f.id === id);
  const sumaBorrador = borrador ? AREAS_VENTA.reduce((s, a) => s + (borrador[a.id] || 0), 0) : 0;
  const falta = total - sumaBorrador;
  const guardar = (areas) => {
    const { ingresos_area, ...resto } = reserva;
    onCambiar(areas ? { ...resto, ingresos_area: areas } : resto);
    setBorrador(null);
  };

  return (
    <div className="border-t border-gray-800/50 pt-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
          <Scale className="w-3.5 h-3.5" /> Margen por área
        </p>
        {!borrador && total > 0 && (
          <button type="button" onClick={() => setBorrador(limpiarAreas(ventas.porArea))} className="text-[11px] text-sky-400 flex items-center gap-1 py-1">
            <Pencil className="w-3 h-3" /> Ajustar venta
          </button>
        )}
      </div>

      {borrador ? (
        <div className="bg-sky-500/5 border border-sky-500/20 rounded-lg p-3 space-y-2">
          <p className="text-[11px] text-gray-400">Reparte los {formatCOP(total)} de la reserva entre las áreas.</p>
          {AREAS_VENTA.map((a) => (
            <label key={a.id} className="flex items-center justify-between gap-2 text-xs text-gray-400">
              <span>{a.nombre}</span>
              <input type="number" inputMode="numeric" min="0" value={borrador[a.id] ?? ""} placeholder="0" onFocus={(e) => e.target.select()}
                onChange={(e) => setBorrador((b) => ({ ...b, [a.id]: Math.max(0, parseInt(e.target.value) || 0) }))}
                className="text-xs py-1.5 px-2 !w-32 text-right" />
            </label>
          ))}
          <p className={`text-[11px] ${falta ? "text-amber-400" : "text-emerald-400"}`}>
            {falta > 0 ? `Faltan ${formatCOP(falta)} por repartir` : falta < 0 ? `Te pasaste por ${formatCOP(-falta)}` : "Suma exacta"}
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={falta !== 0} onClick={() => guardar(limpiarAreas(borrador))} className="flex-1 bg-emerald-500/20 text-emerald-400 text-xs py-2 rounded-lg disabled:opacity-40">Guardar</button>
            {reserva.ingresos_area && <button type="button" onClick={() => guardar(null)} className="flex-1 bg-gray-700/50 text-gray-300 text-xs py-2 rounded-lg">Volver al cálculo</button>}
            <button type="button" onClick={() => setBorrador(null)} className="flex-1 bg-gray-700/50 text-gray-400 text-xs py-2 rounded-lg">Cancelar</button>
          </div>
        </div>
      ) : ventas.modo === "sin_datos" ? (
        <p className="text-xs text-gray-500">
          {datos.error || "Esta reserva no dice cuánto se vendió de cada área."} Toca "Ajustar venta" para repartir el total y ver el margen.
        </p>
      ) : (
        <>
          {r.mayorGanancia && (
            <p className="text-xs text-gray-300 flex items-start gap-1.5 bg-emerald-500/5 border border-emerald-500/20 rounded-lg px-3 py-2">
              <Trophy className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>
                {r.mayorGanancia === r.mayorMargen
                  ? <><b>{nombre(r.mayorGanancia)}</b> dejó la mayor ganancia ({formatCOP(fila(r.mayorGanancia).ganancia)}) y el mejor margen ({pct(fila(r.mayorMargen).margen)}).</>
                  : <><b>{nombre(r.mayorGanancia)}</b> dejó la mayor ganancia ({formatCOP(fila(r.mayorGanancia).ganancia)}). <b>{nombre(r.mayorMargen)}</b> tuvo el mejor margen ({pct(fila(r.mayorMargen).margen)}).</>}
                {r.faltan.length > 0 && " Solo entre las áreas con egresos."}
              </span>
            </p>
          )}
          <div className="space-y-2.5">
            {r.filas.map((f) => (
              <div key={f.id} className="text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-gray-200 font-medium">{f.nombre}</span>
                  {f.sinEgresos
                    ? <span className="text-amber-400">Faltan egresos</span>
                    : <span className="font-mono text-gray-200">{formatCOP(f.ganancia)} <b className={`ml-1 ${colorMargen(f.margen)}`}>{pct(f.margen)}</b></span>}
                </div>
                <div className="text-[11px] text-gray-500">
                  Venta {formatCOP(f.venta)} · Egresos {formatCOP(f.costo)}
                  {f.estimado > 0 && (f.estimado === f.costo ? " (calculados)" : ` (${formatCOP(f.estimado)} calculados)`)}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-baseline justify-between text-xs border-t border-gray-800/50 pt-2">
            <span className="text-white font-bold">Ganancia total{r.faltan.length > 0 && " (parcial)"}</span>
            <span className="font-mono text-white">{formatCOP(r.total.ganancia)} <b className={`ml-1 ${r.faltan.length ? "text-gray-400" : colorMargen(r.total.margen)}`}>{pct(r.total.margen)}</b></span>
          </div>
          <p className="text-[11px] text-gray-500 leading-snug">
            {ORIGEN[ventas.modo]}
            {ventas.sinPrecio.length > 0 && ventas.modo !== "manual" && ` Sin precio propio, no suman a su área: ${ventas.sinPrecio.join(", ")}.`}
          </p>
        </>
      )}
    </div>
  );
}

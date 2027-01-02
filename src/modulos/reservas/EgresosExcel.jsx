// Detalle de la reserva → descargar la plantilla de egresos, subirla llena y revisarla antes de guardar.
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, FileSpreadsheet, Loader2, X } from "lucide-react";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { AREAS, areaDeEgreso, cubrirConCompras } from "./margenPorArea";
import { calculadosPorReemplazar, crearPlantilla, egresosDeFilas, leerExcel, resumenFilas } from "./egresosExcel";

const MAX_MB = 5;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export default function EgresosExcel({ reserva, egresos, dispatch }) {
  const [ocupado, setOcupado] = useState("");
  const [aviso, setAviso] = useState({ texto: "", error: false });
  const [lectura, setLectura] = useState(null);
  const archivo = useRef(null);

  const intentar = async (que, fn) => {
    setOcupado(que);
    setAviso({ texto: "", error: false });
    try { await fn(); } catch (e) { setAviso({ texto: e.message || "Algo falló. Intenta de nuevo.", error: true }); } finally { setOcupado(""); }
  };

  const descargar = () => intentar("plantilla", async () => {
    const url = URL.createObjectURL(new Blob([await crearPlantilla(reserva)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `egresos-${reserva.reserva_id}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });

  const subir = (f) => f && intentar("subir", async () => {
    try {
      if (!/\.xlsx$/i.test(f.name)) throw new Error("El archivo debe ser Excel (.xlsx).");
      if (f.size > MAX_MB * 1024 * 1024) throw new Error(`El archivo pesa más de ${MAX_MB} MB.`);
      setLectura({ ...(await leerExcel(await f.arrayBuffer())), archivo: f.name });
    } finally {
      if (archivo.current) archivo.current.value = "";
    }
  });

  const guardar = (nuevos, reemplazados) => {
    egresos.filter((e) => e.desde_excel).forEach((e) => dispatch({ type: "DELETE_EGRESO", egreso_id: e.egreso_id }));
    nuevos.forEach((e) => dispatch({ type: "ADD_EGRESO", payload: e }));
    reemplazados.forEach((e) => dispatch({ type: "UPDATE_EGRESO", payload: cubrirConCompras(e) }));
    setLectura(null);
    setAviso({ texto: `${plural(nuevos.length, "egreso cargado", "egresos cargados")} desde el Excel.`, error: false });
  };

  const boton = "flex items-center justify-center gap-1.5 text-xs text-emerald-400 py-2 border border-dashed border-emerald-500/30 rounded-lg hover:bg-emerald-500/5 disabled:opacity-60";
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!!ocupado} onClick={descargar} className={boton}>
          {ocupado === "plantilla" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Descargar plantilla
        </button>
        <button type="button" disabled={!!ocupado} onClick={() => archivo.current?.click()} className={boton}>
          {ocupado === "subir" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />} Subir Excel
        </button>
      </div>
      <input ref={archivo} type="file" accept=".xlsx" aria-label="Excel de egresos" className="hidden" onChange={(e) => subir(e.target.files?.[0])} />
      {aviso.texto && <p className={`text-[11px] leading-snug ${aviso.error ? "text-red-300" : "text-gray-400"}`}>{aviso.texto}</p>}
      {lectura && <Revision reserva={reserva} egresos={egresos} lectura={lectura} onCerrar={() => setLectura(null)} onGuardar={guardar} />}
    </div>
  );
}

function Revision({ reserva, egresos, lectura, onCerrar, onGuardar }) {
  const { filas, errores, reservaId, sinCategoria } = lectura;
  const nuevos = useMemo(() => egresosDeFilas(filas, reserva), [filas, reserva]);
  const r = useMemo(() => resumenFilas(filas), [filas]);
  const calculados = useMemo(() => calculadosPorReemplazar(nuevos, egresos), [nuevos, egresos]);
  const [reemplaza, setReemplaza] = useState({});
  const anteriores = egresos.filter((e) => e.desde_excel).length;
  const aMano = egresos.filter((e) => !e.auto && !e.desde_excel).length;
  const otraReserva = reservaId && reservaId !== reserva.reserva_id;

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-stretch sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label="Revisar el Excel">
      <div className="w-full sm:max-w-lg sm:rounded-2xl flex flex-col max-h-[100dvh] sm:max-h-[90vh]" style={{ background: "rgb(var(--fondo))" }}>
        <div className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-white">Revisa antes de guardar</h3>
            <p className="text-xs text-gray-500 truncate">{reserva.cliente} · {lectura.archivo}</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="text-gray-500 p-1"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 space-y-4 text-sm">
          {otraReserva && <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">Esta plantilla es de otra reserva ({reservaId}). Cierra y sube la de {reserva.reserva_id}.</p>}

          <div className="grid grid-cols-3 gap-2 text-center">
            {[["Sí va", r.va, "text-emerald-400"], ["No va", r.noVa, "text-gray-300"], ["Por confirmar", r.porConfirmar, "text-amber-400"]].map(([t, v, c]) => (
              <div key={t} className="border border-gray-800/50 rounded-lg py-2">
                <p className="text-[11px] text-gray-500">{t}</p>
                <p className={`font-mono text-sm ${c}`}>{formatCOP(v)}</p>
              </div>
            ))}
          </div>

          {errores.length > 0 && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 space-y-1">
              <p className="font-semibold">{plural(errores.length, "fila con error no se carga", "filas con error no se cargan")}</p>
              {errores.map((e) => <p key={e.fila}>Fila {e.fila} · {e.texto}</p>)}
            </div>
          )}
          {r.pendientes.length > 0 && (
            <p className="text-xs text-amber-300">Sin decidir en ¿Va?, no se cargan: {r.pendientes.map((f) => f.producto).join(", ")}.</p>
          )}
          {sinCategoria > 0 && (
            <p className="text-xs text-amber-300">{plural(sinCategoria, "producto sin categoría quedó", "productos sin categoría quedaron")} en cocina.</p>
          )}

          {nuevos.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-gray-500 uppercase tracking-wider">{plural(nuevos.length, "egreso por guardar", "egresos por guardar")}</p>
              {nuevos.map((e) => (
                <div key={e.egreso_id} className="flex justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-gray-300 truncate">{e.item}</p>
                    <p className="text-[11px] text-gray-500">
                      {AREAS.find((a) => a.id === areaDeEgreso(e)).nombre} · {e.categoria}{e.total_recibo ? ` · recibo de ${formatCOP(e.total_recibo)}` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-gray-200 pt-0.5">{formatCOP(e.valor_cop)}</span>
                </div>
              ))}
            </div>
          )}

          {calculados.length > 0 && (
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2.5 space-y-2">
              <p className="text-xs text-amber-300">Marca los costos calculados que ya están en este Excel, para no sumarlos dos veces.</p>
              {calculados.map((e) => (
                <label key={e.egreso_id} className="flex items-center gap-2 text-xs text-gray-300 py-0.5">
                  <input type="checkbox" checked={!!reemplaza[e.egreso_id]} onChange={(ev) => setReemplaza((m) => ({ ...m, [e.egreso_id]: ev.target.checked }))} className="rounded" />
                  <span className="flex-1">{e.item}</span><span className="font-mono">{formatCOP(e.valor_cop)}</span>
                </label>
              ))}
            </div>
          )}
          {anteriores > 0 && <p className="text-xs text-gray-400">Reemplaza {plural(anteriores, "egreso que cargaste", "egresos que cargaste")} antes con Excel.</p>}
          {aMano > 0 && <p className="text-xs text-gray-400">Tienes {plural(aMano, "egreso escrito", "egresos escritos")} a mano. Revisa que no {aMano === 1 ? "esté" : "estén"} también en el Excel.</p>}
        </div>

        <div className="flex gap-2 p-5 pt-3">
          <button type="button" onClick={onCerrar} className="btn-secondary flex-1 text-sm">Cancelar</button>
          <button type="button" disabled={!nuevos.length || otraReserva} onClick={() => onGuardar(nuevos, calculados.filter((e) => reemplaza[e.egreso_id]))} className="btn-primary flex-1 text-sm disabled:opacity-40">
            Guardar {formatCOP(r.va)}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

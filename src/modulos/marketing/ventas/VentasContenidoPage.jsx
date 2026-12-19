// Ventas por contenido: cuántas cotizaciones y reservas trae cada pieza (EP-xxx), cada campaña de pauta y cada canal,
// y cuánto cuesta cada reserva. Los cálculos están en src/compartido/utilidades/origenReservas.js.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BarChart3, CalendarCheck, FileText, Loader2, Plus, Trash2, Wallet, AlertTriangle } from "lucide-react";
import PageHeader from "../../../compartido/componentes/PageHeader";
import MetricCard from "../../../compartido/componentes/MetricCard";
import EmptyState from "../../../compartido/componentes/EmptyState";
import { usePrecios } from "../../../compartido/contexto/PreciosContext";
import { formatCOP } from "../../../compartido/utilidades/formatCOP";
import { ventasPorContenido, topeDe, mesDe } from "../../../compartido/utilidades/origenReservas";
import { cotizacionesDelMes, cargarGastos, cargarPiezas, guardarGasto, borrarGasto } from "../../comercial/datos";

const MESES = (() => {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const [y, m] = hoy.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const clave = d.toISOString().slice(0, 7);
    return { clave, nombre: d.toLocaleDateString("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }) };
  });
})();

const costoTexto = (f) => (f.costoPorReserva !== null ? formatCOP(f.costoPorReserva) : f.gasto > 0 ? "Sin reservas" : "—");

function Tabla({ titulo, filas, tope }) {
  return (
    <section className="glass-card p-4">
      <h2 className="text-sm font-semibold text-white mb-3">{titulo}</h2>
      {!filas.length ? <p className="text-sm text-gray-500">Sin datos este mes.</p> : (
        <div className="overflow-x-auto">
          <table className="table-dark">
            <thead><tr><th>Nombre</th><th className="text-right">Cotizaciones</th><th className="text-right">Reservadas</th><th className="text-right">Ingresos</th><th className="text-right">Gasto pauta</th><th className="text-right">Costo / reserva</th></tr></thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.clave || "_"} className={f.sobreTope ? "bg-red-500/10" : ""}>
                  <td className="text-gray-100 max-w-[16rem] truncate" title={f.nombre}>{f.nombre}</td>
                  <td className="text-right">{f.cotizaciones}</td>
                  <td className="text-right text-white font-semibold">{f.reservadas}</td>
                  <td className="text-right whitespace-nowrap">{formatCOP(f.ingresos)}</td>
                  <td className="text-right whitespace-nowrap">{f.gasto ? formatCOP(f.gasto) : "—"}</td>
                  <td className={`text-right whitespace-nowrap font-semibold ${f.sobreTope ? "text-red-400" : "text-gray-200"}`}
                    title={f.sobreTope ? `Pasa el tope de ${formatCOP(tope)} por reserva` : undefined}>
                    {f.sobreTope && <AlertTriangle className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />}{costoTexto(f)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const VACIO = { campana: "", pieza_codigo: "", gasto: "", conversaciones: "", nota: "" };

export default function VentasContenidoPage() {
  const { filas: parametros } = usePrecios() || { filas: [] };
  const tope = topeDe(parametros);
  const [mes, setMes] = useState(MESES[0].clave);
  const [datos, setDatos] = useState({ cotizaciones: [], gastos: [], piezas: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(VACIO);
  const [guardando, setGuardando] = useState(false);

  const cargar = async () => {
    setCargando(true);
    setError("");
    try {
      const [cotizaciones, gastos, piezas] = await Promise.all([cotizacionesDelMes(mes), cargarGastos(), cargarPiezas()]);
      setDatos({ cotizaciones, gastos, piezas });
    } catch (e) { setError(e.message); }
    setCargando(false);
  };
  useEffect(() => { cargar(); }, [mes]); // eslint-disable-line react-hooks/exhaustive-deps

  const v = useMemo(() => ventasPorContenido({ ...datos, mes, tope }), [datos, mes, tope]);
  const gastosMes = datos.gastos.filter((g) => mesDe(g.mes) === mes);
  const campanas = [...new Set(datos.gastos.map((g) => g.campana).filter(Boolean))];

  const registrar = async (e) => {
    e.preventDefault();
    const gasto = Math.round(Number(form.gasto) || 0);
    if (!form.campana.trim() || gasto <= 0) { setError("Escribe la campaña y el gasto del mes."); return; }
    setGuardando(true);
    setError("");
    try {
      await guardarGasto({
        mes: `${mes}-01`, campana: form.campana.trim(), pieza_codigo: form.pieza_codigo || null, gasto,
        conversaciones: form.conversaciones === "" ? null : Math.max(0, Math.round(Number(form.conversaciones) || 0)), nota: form.nota.trim() || null,
      });
      setForm(VACIO);
      await cargar();
    } catch (x) { setError(x.message); }
    setGuardando(false);
  };
  const quitar = async (id) => {
    if (!window.confirm("¿Borrar este gasto?")) return;
    try { await borrarGasto(id); await cargar(); } catch (x) { setError(x.message); }
  };
  const set = (k, val) => setForm((f) => ({ ...f, [k]: val }));
  const t = v.totales;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <Link to="/marketing" className="text-sm text-gray-400 flex items-center gap-1"><ArrowLeft className="w-4 h-4" /> Oficina</Link>
      <PageHeader title="Ventas por contenido" subtitle={`Qué pieza, campaña y canal trae reservas, y cuánto cuesta cada una. Tope: ${formatCOP(tope)} por reserva (se cambia en Precios).`}
        action={
          <select value={mes} onChange={(e) => setMes(e.target.value)} className="sm:w-56" aria-label="Mes">
            {MESES.map((m) => <option key={m.clave} value={m.clave}>{m.nombre}</option>)}
          </select>
        } />

      {error && !cargando && /13_origen_reservas/.test(error) ? (
        <EmptyState icon={BarChart3} title="Falta preparar la base de datos" message={error} action={{ label: "Reintentar", onClick: cargar }} />
      ) : cargando ? <Loader2 className="w-6 h-6 animate-spin text-emerald-300" /> : (
        <>
          {error && <p className="text-sm text-red-300">{error}</p>}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <MetricCard label="Cotizaciones" value={t.cotizaciones} sub={t.sinCanal ? `${t.sinCanal} sin canal` : "Todas con canal"} icon={FileText} colorVariant={t.sinCanal ? "bark" : "earth"} />
            <MetricCard label="Reservadas" value={t.reservadas} sub={formatCOP(t.ingresos)} icon={CalendarCheck} colorVariant="earth" />
            <MetricCard label="Gasto en pauta" value={formatCOP(t.gasto)} sub={t.conversaciones ? `${t.conversaciones} conversaciones` : "Regístralo abajo"} icon={Wallet} colorVariant="sky" />
            <MetricCard label="Costo por reserva" value={t.costoPorReserva !== null ? formatCOP(t.costoPorReserva) : t.gasto ? "Sin reservas" : "—"}
              sub={t.sobreTope ? `Pasa el tope de ${formatCOP(tope)}` : `Tope ${formatCOP(tope)}`} icon={BarChart3} colorVariant={t.sobreTope ? "danger" : "earth"} />
          </div>

          <Tabla titulo="Por pieza (código EP)" filas={v.porPieza} tope={tope} />
          <Tabla titulo="Por campaña" filas={v.porCampana} tope={tope} />
          <Tabla titulo="Por canal" filas={v.porCanal} tope={tope} />

          <section className="glass-card p-4">
            <h2 className="text-sm font-semibold text-white mb-1">Gasto de pauta del mes</h2>
            <p className="text-[11px] text-gray-500 mb-3">Mientras no haya conexión con Meta Ads, anota aquí lo que gastó cada campaña en el mes (lo ves en el Administrador de anuncios).</p>
            <form onSubmit={registrar} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-end">
              <label className="block lg:col-span-2"><span className="text-xs text-gray-400 mb-1 block">Campaña</span>
                <input type="text" list="campanas-pauta" value={form.campana} onChange={(e) => set("campana", e.target.value)} placeholder="Navidad 2026" />
                <datalist id="campanas-pauta">{campanas.map((c) => <option key={c} value={c} />)}</datalist></label>
              <label className="block"><span className="text-xs text-gray-400 mb-1 block">Pieza (opcional)</span>
                <select value={form.pieza_codigo} onChange={(e) => set("pieza_codigo", e.target.value)}>
                  <option value="">Sin pieza</option>
                  {datos.piezas.map((p) => <option key={p.codigo} value={p.codigo}>{p.codigo} · {p.tema}</option>)}
                </select></label>
              <label className="block"><span className="text-xs text-gray-400 mb-1 block">Gasto (COP)</span>
                <input type="number" min={0} step={1000} inputMode="numeric" value={form.gasto} onChange={(e) => set("gasto", e.target.value)} /></label>
              <label className="block"><span className="text-xs text-gray-400 mb-1 block">Conversaciones</span>
                <input type="number" min={0} inputMode="numeric" value={form.conversaciones} onChange={(e) => set("conversaciones", e.target.value)} placeholder="opcional" /></label>
              <label className="block sm:col-span-2 lg:col-span-4"><span className="text-xs text-gray-400 mb-1 block">Nota</span>
                <input type="text" value={form.nota} onChange={(e) => set("nota", e.target.value)} placeholder="opcional" /></label>
              <button type="submit" disabled={guardando} className="btn-primary flex items-center justify-center gap-2">
                {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Registrar
              </button>
            </form>
            {gastosMes.length > 0 && (
              <ul className="divide-y divide-gray-800/60 mt-3 text-sm">
                {gastosMes.map((g) => (
                  <li key={g.id} className="py-2 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-gray-100 truncate">{g.campana}{g.pieza_codigo ? ` · ${g.pieza_codigo}` : ""}</p>
                      {(g.nota || g.conversaciones != null) && <p className="text-[11px] text-gray-500 truncate">{g.conversaciones != null ? `${g.conversaciones} conversaciones` : ""}{g.nota ? ` · ${g.nota}` : ""}</p>}
                    </div>
                    <span className="text-white whitespace-nowrap">{formatCOP(g.gasto)}</span>
                    <button onClick={() => quitar(g.id)} className="p-1.5 text-gray-500 hover:text-red-400" aria-label="Borrar gasto"><Trash2 className="w-4 h-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

// Lista de tomas para salir a grabar (pensada para el celular): agrupada por lugar, con casillas para marcar lo grabado.
// Se guarda en contenido_plan.propuesta.tomas; la carpeta de Drive de la salida en propuesta.drive_tomas.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Camera, CheckCircle2, Circle, ExternalLink, FolderOpen, Loader2, MapPin, RefreshCw, Sparkles, Sun } from "lucide-react";
import PageHeader from "../../../compartido/componentes/PageHeader";
import EmptyState from "../../../compartido/componentes/EmptyState";
import { agruparPorLugar } from "../../../compartido/utilidades/origenReservas";
import { piezasParaGrabar, guardarTomasEnPlan, actualizarPropuesta, pedirTomasAMateo } from "./datosTomas";

const PLANO = { general: "General", medio: "Medio", detalle: "Detalle", pov: "POV" };
const etiquetaPieza = (f) => `${f.codigo ? `${f.codigo} · ` : ""}${f.tema}`;

export default function ListaTomasPage() {
  const [params, setParams] = useSearchParams();
  const [piezas, setPiezas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [pidiendo, setPidiendo] = useState(false);
  const [drive, setDrive] = useState("");
  const idElegido = params.get("plan") || "";

  const cargar = async () => {
    setCargando(true);
    setError("");
    try { setPiezas(await piezasParaGrabar()); } catch (e) { setError(e.message); }
    setCargando(false);
  };
  useEffect(() => { cargar(); }, []);

  const pieza = piezas.find((p) => p.id === idElegido) || null;
  const tomas = pieza?.propuesta?.tomas || [];
  const grupos = useMemo(() => agruparPorLugar(tomas), [tomas]);
  const grabadas = tomas.filter((t) => t.grabada).length;
  useEffect(() => { setDrive(pieza?.propuesta?.drive_tomas || ""); }, [pieza?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const ponerEnPieza = (id, propuesta) => setPiezas((ps) => ps.map((p) => (p.id === id ? { ...p, propuesta: { ...p.propuesta, ...propuesta } } : p)));

  const marcar = async (i) => {
    const nuevas = tomas.map((t, j) => (j === i ? { ...t, grabada: !t.grabada } : t));
    ponerEnPieza(pieza.id, { tomas: nuevas });
    try { await guardarTomasEnPlan(pieza.id, nuevas); } catch (e) { setError(`No se guardó la marca: ${e.message}`); }
  };

  const pedirAMateo = async () => {
    if (tomas.length && !window.confirm("Mateo va a rehacer la lista y se pierden las marcas de lo grabado. ¿Seguimos?")) return;
    setPidiendo(true);
    setError("");
    try {
      const nuevas = await pedirTomasAMateo(pieza);
      await guardarTomasEnPlan(pieza.id, nuevas);
      ponerEnPieza(pieza.id, { tomas: nuevas });
    } catch (e) { setError(e.message); }
    setPidiendo(false);
  };

  const guardarDrive = async () => {
    const valor = drive.trim();
    if (valor === (pieza.propuesta?.drive_tomas || "")) return;
    try { ponerEnPieza(pieza.id, await actualizarPropuesta(pieza.id, { drive_tomas: valor })); } catch (e) { setError(e.message); }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <Link to="/marketing" className="text-sm text-gray-400 flex items-center gap-1"><ArrowLeft className="w-4 h-4" /> Oficina</Link>
      <PageHeader title="Lista de tomas" subtitle="Graba todo lo de un lugar en una sola salida. Siempre vertical 9:16." />

      {cargando ? <Loader2 className="w-6 h-6 animate-spin text-emerald-300" /> : (
        <>
          <label className="block">
            <span className="text-xs text-gray-400 uppercase tracking-wide mb-1 block">Pieza</span>
            <select value={idElegido} onChange={(e) => setParams(e.target.value ? { plan: e.target.value } : {})}>
              <option value="">Elige el video que vas a grabar</option>
              {piezas.map((p) => <option key={p.id} value={p.id}>{etiquetaPieza(p)}{p.propuesta?.tomas?.length ? ` (${p.propuesta.tomas.length} tomas)` : ""}</option>)}
            </select>
          </label>

          {error && <p className="text-sm text-red-300">{error}</p>}

          {!pieza ? (
            <EmptyState icon={Camera} title="Elige una pieza" message={piezas.length ? "Arriba están los reels del plan. Si no tiene lista, Mateo la arma." : "No hay reels aprobados en el plan. Apruébalos en la reunión de la Oficina o arma uno en Video con guion."} />
          ) : (
            <>
              <div className="glass-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-white font-semibold truncate">{pieza.tema}</p>
                    {pieza.propuesta?.gancho && <p className="text-xs text-gray-400">Gancho: {pieza.propuesta.gancho}</p>}
                  </div>
                  {tomas.length > 0 && <span className="text-sm font-semibold text-lime-300 whitespace-nowrap">{grabadas}/{tomas.length}</span>}
                </div>
                {pieza.estado === "propuesta" && (
                  <p className="text-xs text-amber-300 rounded-lg border border-amber-400/40 bg-amber-400/5 px-3 py-2">
                    {pieza.codigo ? `${pieza.codigo} · ` : ""}Por aprobar. Apruébala en la Oficina antes de salir a grabar.
                  </p>
                )}
                {tomas.length > 0 && (
                  <div className="h-2 rounded-full bg-gray-800 overflow-hidden"><div className="h-full bg-lime-400 rounded-full transition-all" style={{ width: `${(grabadas / tomas.length) * 100}%` }} /></div>
                )}
                <label className="block">
                  <span className="text-xs text-gray-400 mb-1 flex items-center gap-1"><FolderOpen className="w-3.5 h-3.5" /> Carpeta de Drive de esta salida</span>
                  <div className="flex gap-2">
                    <input type="text" inputMode="url" value={drive} onChange={(e) => setDrive(e.target.value)} onBlur={guardarDrive}
                      placeholder="https://drive.google.com/drive/folders/…" />
                    {pieza.propuesta?.drive_tomas && (
                      <a href={pieza.propuesta.drive_tomas} target="_blank" rel="noreferrer" className="btn-secondary flex items-center gap-1 whitespace-nowrap px-3"><ExternalLink className="w-4 h-4" /> Abrir</a>
                    )}
                  </div>
                </label>
                <button onClick={pedirAMateo} disabled={pidiendo} className={`${tomas.length ? "btn-secondary" : "btn-primary"} w-full flex items-center justify-center gap-2`}>
                  {pidiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : tomas.length ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                  {pidiendo ? "Mateo está armando la lista…" : tomas.length ? "Pedirle a Mateo otra lista" : "Pedirle la lista a Mateo"}
                </button>
              </div>

              {grupos.map((g) => (
                <section key={g.lugar} className="glass-card p-3 sm:p-4">
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-2">
                    <MapPin className="w-4 h-4 text-emerald-400" /> {g.lugar}
                    <span className="ml-auto text-xs text-gray-400">{g.grabadas}/{g.total}</span>
                  </h2>
                  <ul className="space-y-2">
                    {g.tomas.map((t) => (
                      <li key={t.i}>
                        <button onClick={() => marcar(t.i)} className={`w-full text-left flex gap-3 rounded-xl p-3 border transition ${t.grabada ? "border-lime-500/40 bg-lime-500/10" : "border-white/10 bg-white/5 active:bg-white/10"}`}>
                          {t.grabada ? <CheckCircle2 className="w-6 h-6 text-lime-300 flex-shrink-0" /> : <Circle className="w-6 h-6 text-gray-500 flex-shrink-0" />}
                          <div className="min-w-0 flex-1">
                            <p className={`text-[15px] ${t.grabada ? "text-gray-400 line-through" : "text-gray-100"}`}>{t.accion || "Toma"}</p>
                            <p className="text-xs text-gray-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                              {t.escena != null && <span>Escena {t.escena}</span>}
                              <span className="text-sky-300">{PLANO[t.plano] || t.plano}</span>
                              <span>{String(t.segundos).replace(".", ",")} s</span>
                              {t.hora_luz && <span className="flex items-center gap-1"><Sun className="w-3 h-3" />{t.hora_luz}</span>}
                            </p>
                            {t.nota && <p className="text-xs text-amber-200/80 mt-1">{t.nota}</p>}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}

// Cotizaciones: lista y editor. Las que arme el agente de WhatsApp llegarán aquí como borrador para aprobarlas.
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, FileText, Upload } from "lucide-react";
import { useAuth } from "../../compartido/contexto/AuthContext";
import { useReservas } from "../../compartido/contexto/ReservasContext";
import { reservaDesdeCotizacion, esReservaDeCotizacion } from "./aReserva";
import PageHeader from "../../compartido/componentes/PageHeader";
import { cargarCatalogo, cargarDescuentos, cargarPlanes, listarCotizaciones, cargarEmpresa, subirPdfOriginal, MENSAJE_FALTA_14 } from "./datos";
import { ESTADOS, pesos, fechasTexto, PLAN_NOCHE } from "./calculo";
import { leerPdf, cotizacionDesdePdf, revisarArchivo } from "./importarPdf";
import EditorCotizacion, { cotizacionNueva } from "./EditorCotizacion";

export default function CotizacionesPage() {
  const { usuario } = useAuth();
  const { state, dispatch } = useReservas();
  const [datos, setDatos] = useState(null); // { catalogo, planes, descuentos }
  const [lista, setLista] = useState([]);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState("activas");
  const [abierta, setAbierta] = useState(null);
  const [avisosPdf, setAvisosPdf] = useState([]);
  const [leyendo, setLeyendo] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [catalogo, planes, descuentos, cots, empresa] = await Promise.all([cargarCatalogo(), cargarPlanes(), cargarDescuentos(), listarCotizaciones(), cargarEmpresa()]);
      setDatos({ catalogo, planes, descuentos, empresa });
      setLista(cots);
      setError(planes.length ? "" : "No hay planes cargados. Corre privado/08_datos_iniciales.sql en Supabase → SQL Editor.");
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  // Subir una cotización hecha por fuera: la IA la lee y se abre llena para revisarla (no se guarda sola)
  const subirCotizacion = async (archivo) => {
    const problema = revisarArchivo(archivo);
    if (problema) { setError(problema); return; }
    setError("");
    setLeyendo(true);
    try {
      const leido = await leerPdf(archivo, datos.planes, datos.catalogo);
      const pdfUrl = await subirPdfOriginal(archivo);
      const { cot, avisos } = cotizacionDesdePdf(leido, { ...datos, pdfUrl, usuario, existentes: lista });
      setAvisosPdf(avisos);
      setAbierta(cot);
    } catch (e) {
      setError(`No se pudo leer el PDF: ${e.message}`);
    } finally {
      setLeyendo(false);
    }
  };

  // Desde Reservas → "Nueva cotización" (toda reserva nace de una cotización)
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get("nueva") && datos?.planes.length) {
      setAbierta(cotizacionNueva(datos.planes[0], datos.catalogo, usuario));
      setParams({}, { replace: true });
    }
  }, [params, datos, usuario, setParams]);

  const actualizarEnLista = (c) => setLista((l) => (l.some((x) => x.id === c.id) ? l.map((x) => (x.id === c.id ? c : x)) : [c, ...l]));

  // Cotizaciones ya reservadas que todavía no están en Reservas (las hechas antes de que existiera el enlace)
  const faltanEnReservas = lista.filter((c) => c.estado === "reservada" && c.llegada && !state.reservas.some((r) => esReservaDeCotizacion(r, c)));
  const pasarTodas = () => faltanEnReservas.forEach((c) => dispatch({ type: "ADD_RESERVA", payload: reservaDesdeCotizacion(c, datos?.planes.find((p) => p.id === c.plan_id)) }));

  if (abierta && datos) {
    return (
      <EditorCotizacion key={abierta.id || "nueva"} inicial={abierta} {...datos} avisosPdf={avisosPdf}
        onVolver={() => { setAbierta(null); setAvisosPdf([]); }} onGuardada={actualizarEnLista} />
    );
  }

  const nombrePlan = (id) => datos?.planes.find((p) => p.id === id);
  const visibles = lista.filter((c) => (filtro === "activas" ? !["descartada", "reservada"].includes(c.estado) : filtro === "todas" || c.estado === filtro));
  const porAprobar = lista.filter((c) => c.estado === "borrador").length;

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader
        title="Cotizaciones"
        subtitle={porAprobar ? `${porAprobar} por revisar y aprobar` : "Arma la propuesta, apruébala y descarga el PDF para el cliente"}
        action={
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <label className={`btn-secondary w-full sm:w-auto flex items-center justify-center gap-2 cursor-pointer ${!datos?.planes.length || leyendo ? "opacity-40 pointer-events-none" : ""}`}>
            <Upload className="w-5 h-5" /> {leyendo ? "Leyendo el PDF…" : "Subir PDF"}
            <input type="file" accept="application/pdf,.pdf" className="hidden" disabled={!datos?.planes.length || leyendo}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) subirCotizacion(f); }} />
          </label>
          <button disabled={!datos?.planes.length} onClick={() => setAbierta(cotizacionNueva(datos.planes[0], datos.catalogo, usuario))}
            className="btn-primary w-full sm:w-auto flex items-center justify-center gap-2 disabled:opacity-40">
            <Plus className="w-5 h-5" /> Nueva cotización
          </button>
          </div>
        }
      />
      {error && <p className="text-sm text-amber-300 glass-card p-3 mb-4">{error}</p>}
      {datos?.planes.length > 0 && !datos.planes.some((p) => p.id === PLAN_NOCHE) && (
        <p className="text-xs text-amber-300 glass-card p-3 mb-4">Falta el plan "Noche con desayuno". {MENSAJE_FALTA_14}</p>
      )}
      {datos && faltanEnReservas.length > 0 && (
        <div className="glass-card p-3 mb-4 flex flex-col sm:flex-row sm:items-center gap-2 justify-between border border-amber-400/30">
          <p className="text-sm text-amber-200">
            {faltanEnReservas.length === 1 ? "1 cotización reservada no está" : `${faltanEnReservas.length} cotizaciones reservadas no están`} en Reservas
            {" "}(N° {faltanEnReservas.map((c) => c.numero).join(", ")}).
          </p>
          <button onClick={pasarTodas} className="btn-primary text-sm">Pasar a Reservas</button>
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
        {[["activas", "Activas"], ...Object.entries(ESTADOS).map(([k, v]) => [k, v.nombre]), ["todas", "Todas"]].map(([k, v]) => (
          <button key={k} onClick={() => setFiltro(k)}
            className={`flex-shrink-0 text-sm px-3 py-1.5 rounded-full border ${filtro === k ? "border-lime-400 text-lime-300 bg-lime-400/10" : "border-white/10 text-gray-400"}`}>{v}</button>
        ))}
      </div>

      {!visibles.length ? (
        <div className="glass-card p-8 text-center text-gray-400">
          <FileText className="w-8 h-8 mx-auto mb-2 opacity-60" />
          No hay cotizaciones aquí todavía.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibles.map((c) => {
            const p = nombrePlan(c.plan_id);
            const e = ESTADOS[c.estado] || ESTADOS.borrador;
            return (
              <button key={c.id} onClick={() => setAbierta(c)} className="glass-card-hover p-4 text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-gray-400">N° {c.numero}{c.origen === "whatsapp" ? " · WhatsApp" : ""}{c.cliente?.propuesta?.numero_pdf && c.cliente.propuesta.numero_pdf !== String(c.numero) ? ` · PDF N° ${c.cliente.propuesta.numero_pdf}` : ""}</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: `${e.color}22`, color: e.color }}>{e.nombre}</span>
                </div>
                <p className="text-white font-semibold mt-1 truncate">{c.cliente?.nombre || "Sin nombre"}</p>
                <p className="text-sm text-gray-400 truncate">{p?.nombre || c.plan_id} · {fechasTexto(c.llegada, p?.dias || 1)}</p>
                <div className="flex items-end justify-between mt-2">
                  <span className="text-xs text-gray-500">{(c.adultos || 0) + (c.ninos5 || 0) + (c.menores5 || 0)} personas{c.creado_por ? ` · ${c.creado_por}` : ""}</span>
                  <span className="text-lime-300 font-bold">{pesos(c.totales?.total || 0)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

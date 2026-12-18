import { useEffect, useMemo, useState } from "react";
import { ClipboardCheck, Smile, Users, BadgeCheck, Repeat, RefreshCw, AlertTriangle, Camera, MessageCircle } from "lucide-react";
import PageHeader from "../../compartido/componentes/PageHeader";
import MetricCard from "../../compartido/componentes/MetricCard";
import EmptyState from "../../compartido/componentes/EmptyState";
import ExportButton from "../../compartido/componentes/ExportButton";
import { useAuth } from "../../compartido/contexto/AuthContext";
import { PLANES, parsearEncuestas, filtrarRespuestas, resumirEncuestas, filasResumenCSV } from "./calculo";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev";
const MENSAJE_CONECTAR = "Conecta la hoja de encuestas: compártela con la cuenta de servicio y agrega ENCUESTAS_SHEET_ID en Cloudflare";

const fmt = (v, sufijo = "") => (v === null || v === undefined ? "—" : `${String(v).replace(".", ",")}${sufijo}`);
const fechaCorta = (iso) => (iso ? iso.split("-").reverse().join("/") : "Sin fecha");

function Ranking({ titulo, lista }) {
  return (
    <div className="glass-card p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-white mb-3">{titulo}</h3>
      {!lista.length ? (
        <p className="text-sm text-gray-500">Todavía no hay calificaciones.</p>
      ) : (
        <ul className="space-y-2">
          {lista.map((x) => (
            <li key={`${x.categoria}|${x.item}`} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${x.aMejorar ? "bg-red-500/10 border border-red-500/30" : "bg-white/5"}`}>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-100 truncate">{x.item}</p>
                <div className="h-1.5 mt-1 rounded-full bg-gray-800 overflow-hidden">
                  <div className={`h-full rounded-full ${x.aMejorar ? "bg-red-400" : "bg-emerald-500"}`} style={{ width: `${(x.promedio / 5) * 100}%` }} />
                </div>
              </div>
              {x.aMejorar && <span className="text-[10px] uppercase tracking-wide text-red-300 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />A mejorar</span>}
              <span className="text-sm font-semibold text-white w-10 text-right">{fmt(x.promedio)}</span>
              <span className="text-[11px] text-gray-500 w-10 text-right">({x.respuestas})</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ListaContactos({ titulo, icon: Icon, lista }) {
  return (
    <div className="glass-card p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2"><Icon className="w-4 h-4 text-emerald-400" />{titulo} <span className="text-gray-500 font-normal">({lista.length})</span></h3>
      {!lista.length ? (
        <p className="text-sm text-gray-500">Nadie todavía en este filtro.</p>
      ) : (
        <ul className="divide-y divide-gray-800/60 max-h-80 overflow-y-auto">
          {lista.map((c, i) => (
            <li key={`${c.celular}-${i}`} className="py-2 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="text-gray-100 truncate">{c.nombre || "Sin nombre"}</p>
                <p className="text-[11px] text-gray-500">{fechaCorta(c.fecha)} · {c.plan}</p>
              </div>
              {c.celular ? <a href={`tel:${c.celular.replace(/\s/g, "")}`} className="text-emerald-400 whitespace-nowrap">{c.celular}</a> : <span className="text-gray-600">Sin celular</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function EncuestasPage() {
  const { usuario } = useAuth();
  const [pestañas, setPestañas] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState({ plan: "", desde: "", hasta: "" });

  const cargar = async () => {
    setCargando(true);
    setError("");
    try {
      const r = await fetch(`${WORKER_URL}/sheets/read-encuestas`);
      const datos = await r.json().catch(() => ({}));
      if (!r.ok || datos.error) throw new Error(datos.error || `Error ${r.status}`);
      setPestañas(datos.pestañas || []);
    } catch (e) {
      setError(e.message);
      setPestañas(null);
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => { cargar(); }, []);

  const todas = useMemo(() => parsearEncuestas(pestañas || []), [pestañas]);
  const respuestas = useMemo(() => filtrarRespuestas(todas, filtro), [todas, filtro]);
  const r = useMemo(() => resumirEncuestas(respuestas), [respuestas]);
  const set = (k, v) => setFiltro((f) => ({ ...f, [k]: v }));

  const recargar = (
    <button onClick={cargar} disabled={cargando} className="btn-secondary text-xs flex items-center gap-1.5">
      <RefreshCw className={`w-3.5 h-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar
    </button>
  );

  if (cargando && !pestañas) {
    return (
      <div>
        <PageHeader title="Encuestas" subtitle="Satisfacción de los visitantes" />
        <p className="text-gray-400 text-sm">Cargando respuestas...</p>
      </div>
    );
  }

  if (error || !pestañas) {
    return (
      <div>
        <PageHeader title="Encuestas" subtitle="Satisfacción de los visitantes" />
        <EmptyState icon={ClipboardCheck} title="No pude leer las encuestas" message={MENSAJE_CONECTAR} action={{ label: "Reintentar", onClick: cargar }} />
        {error && <p className="text-center text-xs text-gray-600">Detalle: {error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Encuestas"
        subtitle={`Satisfacción de los visitantes · ${todas.length} respuestas en total`}
        action={
          <div className="flex gap-2 sm:justify-end">
            {recargar}
            <ExportButton filas={filasResumenCSV(r)} nombreArchivo={`encuestas_resumen_${new Date().toISOString().slice(0, 10)}.csv`} etiqueta="Resumen CSV" />
          </div>
        }
      />

      {/* 1. Filtros */}
      <div className="glass-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="block">
          <span className="text-xs text-gray-400 uppercase tracking-wide mb-1 block">Plan</span>
          <select value={filtro.plan} onChange={(e) => set("plan", e.target.value)}>
            <option value="">Todos los planes</option>
            {PLANES.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-gray-400 uppercase tracking-wide mb-1 block">Visita desde</span>
          <input type="date" value={filtro.desde} onChange={(e) => set("desde", e.target.value)} />
        </label>
        <label className="block">
          <span className="text-xs text-gray-400 uppercase tracking-wide mb-1 block">Visita hasta</span>
          <input type="date" value={filtro.hasta} onChange={(e) => set("hasta", e.target.value)} />
        </label>
      </div>

      {!respuestas.length ? (
        <EmptyState icon={ClipboardCheck} title="Sin respuestas" message={todas.length ? "No hay respuestas con estos filtros. Prueba con otro plan o rango de fechas." : "La hoja está conectada pero todavía nadie ha respondido."} />
      ) : (
        <>
          {/* 2. Tarjetas */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <MetricCard label="NPS" value={fmt(r.nps)} sub={`${r.promotores} prom. · ${r.detractores} detr.`} icon={Smile} colorVariant={r.nps === null || r.nps >= 50 ? "earth" : r.nps >= 0 ? "bark" : "danger"} />
            <MetricCard label="Satisfacción" value={fmt(r.satisfaccion, " / 10")} sub="Promedio" icon={ClipboardCheck} colorVariant="sky" />
            <MetricCard label="Respuestas" value={r.respuestas} sub={filtro.plan ? PLANES.find((p) => p.id === filtro.plan)?.nombre : "Todos los planes"} icon={Users} colorVariant="earth" />
            <MetricCard label="Promesa cumplida" value={fmt(r.promesa, " %")} sub='"Sí, todo"' icon={BadgeCheck} colorVariant="bark" />
            <MetricCard label="Volvería" value={fmt(r.volveria, " %")} sub={`WhatsApp: ${fmt(r.whatsapp, " %")}`} icon={Repeat} colorVariant="earth" className="col-span-2 lg:col-span-1" />
          </div>

          {/* 3. Rankings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Ranking titulo="Experiencias (nota 1 a 5)" lista={r.experiencias} />
            <Ranking titulo="Operación (nota 1 a 5)" lista={r.operacion} />
          </div>

          {/* 4. Canales */}
          <div className="glass-card p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-white mb-3">¿Cómo supieron de Earth Park?</h3>
            {!r.canales.length ? <p className="text-sm text-gray-500">Sin datos.</p> : (
              <ul className="space-y-2">
                {r.canales.map((c) => (
                  <li key={c.canal} className="flex items-center gap-3 text-sm">
                    <span className="w-32 sm:w-44 truncate text-gray-200">{c.canal}</span>
                    <div className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden">
                      <div className="h-full bg-sky-500 rounded-full" style={{ width: `${(c.total / r.canales[0].total) * 100}%` }} />
                    </div>
                    <span className="w-8 text-right text-white font-semibold">{c.total}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 5. Comentarios */}
          <div className="glass-card p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-white mb-3">Comentarios <span className="text-gray-500 font-normal">({r.comentarios.length})</span></h3>
            {!r.comentarios.length ? <p className="text-sm text-gray-500">Nadie dejó comentarios en este filtro.</p> : (
              <ul className="space-y-3 max-h-[28rem] overflow-y-auto">
                {r.comentarios.map((c, i) => (
                  <li key={i} className="rounded-xl bg-white/5 p-3 text-sm">
                    <p className="text-[11px] text-gray-500 mb-1">{fechaCorta(c.fecha)} · {c.plan}</p>
                    {c.disfruto && <p className="text-gray-200"><span className="text-emerald-400">Lo que más disfrutó:</span> {c.disfruto}</p>}
                    {c.mejoraria && <p className="text-gray-200 mt-1"><span className="text-amber-400">Qué mejoraría:</span> {c.mejoraria}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 6. Contactos: datos personales, solo con la sesión iniciada y fuera del CSV */}
          {usuario && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ListaContactos titulo="Autorizaron imágenes" icon={Camera} lista={r.autorizanImagenes} />
              <ListaContactos titulo="Aceptan WhatsApp" icon={MessageCircle} lista={r.aceptanWhatsapp} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import {
  ClipboardCheck, Smile, Users, BadgeCheck, Repeat, RefreshCw, AlertTriangle, Camera, MessageCircle,
  Star, Quote, Handshake, Wrench, MessageSquare, UsersRound,
} from "lucide-react";
import PageHeader from "../../compartido/componentes/PageHeader";
import MetricCard from "../../compartido/componentes/MetricCard";
import EmptyState from "../../compartido/componentes/EmptyState";
import ExportButton from "../../compartido/componentes/ExportButton";
import { useAuth } from "../../compartido/contexto/AuthContext";
import { usePrecios } from "../../compartido/contexto/PreciosContext";
import { PLANES, parsearEncuestas, filtrarRespuestas, resumirEncuestas, filasResumenCSV } from "./calculo";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev";
const MENSAJE_CONECTAR = "Conecta la hoja de encuestas: compártela con la cuenta de servicio y agrega ENCUESTAS_SHEET_ID en Cloudflare";
const CLAVE_GRUPOS = "encuestas_grupos"; // tabla parametros: { "<nombre de la pestaña>": personas }

// Cómo agregar al formulario una pregunta que falta (tooltip de las tarjetas)
const COMO_AGREGAR = {
  nps: "Agrega al formulario la pregunta «¿Qué tan probable es que recomiendes Earth Park a un amigo?» con escala lineal de 0 a 10.",
  satisfaccion: "Agrega «En general, ¿cómo evalúas la experiencia vivida durante todo el día?» con escala lineal de 1 a 10.",
  promesa: "Agrega «¿Recibiste lo que te prometimos?» con opción única: «Sí, todo», «En parte», «No».",
  volver: "Agrega «¿Te gustaría volver a Earth Park?» con opción única: «Sí» / «No».",
  canal: "Agrega «¿Cómo supiste de Earth Park?» con casillas: Instagram, TikTok, Facebook, Amigos o familia, Empresa o colegio, Otro.",
};
const NO_PREGUNTO = "No se preguntó";

const fmt = (v, sufijo = "") => (v === null || v === undefined ? "—" : `${String(v).replace(".", ",")}${sufijo}`);
const fechaCorta = (iso) => (iso ? iso.split("-").reverse().join("/") : "Sin fecha");

function Seccion({ titulo, icon: Icon, total, children }) {
  return (
    <div className="glass-card p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
        {Icon && <Icon className="w-4 h-4 text-emerald-400" />}
        {titulo}
        {total !== undefined && <span className="text-gray-500 font-normal">({total})</span>}
      </h3>
      {children}
    </div>
  );
}

const Vacio = ({ children }) => <p className="text-sm text-gray-500">{children}</p>;

function FilaNota({ x, resaltar = true }) {
  const mal = resaltar && x.aMejorar;
  return (
    <li className={`flex items-center gap-3 rounded-xl px-3 py-2 ${mal ? "bg-red-500/10 border border-red-500/30" : "bg-white/5"}`} title={x.pregunta}>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-gray-100 truncate">{x.item}</p>
        <div className="h-1.5 mt-1 rounded-full bg-gray-800 overflow-hidden">
          <div className={`h-full rounded-full ${mal ? "bg-red-400" : "bg-emerald-500"}`} style={{ width: `${(x.promedio / 5) * 100}%` }} />
        </div>
      </div>
      {mal && <span className="text-[10px] uppercase tracking-wide text-red-300 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />A mejorar</span>}
      <div className="text-right">
        <p className="text-sm font-semibold text-white">{fmt(x.promedio)}</p>
        {x.escala === 10 && x.promedioOriginal !== null && <p className="text-[10px] text-gray-500 whitespace-nowrap">{fmt(x.promedioOriginal)} de 10</p>}
      </div>
      <span className="text-[11px] text-gray-500 w-8 text-right">({x.respuestas})</span>
    </li>
  );
}

function Ranking({ categoria, resumenAliados }) {
  return (
    <Seccion titulo={`${categoria.nombre} (nota 1 a 5)`}>
      {categoria.id === "aliados" && resumenAliados && (
        <div className="mb-2"><FilaNota x={{ ...resumenAliados, item: "En general, experiencias externas", pregunta: "Resumen de los aliados" }} resaltar={false} /></div>
      )}
      <ul className="space-y-2">{categoria.items.map((x) => <FilaNota key={x.item} x={x} />)}</ul>
    </Seccion>
  );
}

function Barras({ lista, campo, color = "bg-sky-500" }) {
  const max = lista[0]?.total || 1;
  return (
    <ul className="space-y-2">
      {lista.map((c) => (
        <li key={c[campo]} className="flex items-center gap-3 text-sm">
          <span className="w-32 sm:w-48 truncate text-gray-200" title={c[campo]}>{c[campo]}</span>
          <div className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden">
            <div className={`h-full ${color} rounded-full`} style={{ width: `${(c.total / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right text-white font-semibold">{c.total}</span>
        </li>
      ))}
    </ul>
  );
}

const Meta = ({ t }) => <p className="text-[11px] text-gray-500 mb-1">{fechaCorta(t.fecha)} · {t.grupo}</p>;

function ListaContactos({ titulo, icon, lista }) {
  return (
    <Seccion titulo={titulo} icon={icon} total={lista.length}>
      {!lista.length ? <Vacio>Nadie todavía en este filtro.</Vacio> : (
        <ul className="divide-y divide-gray-800/60 max-h-80 overflow-y-auto">
          {lista.map((c, i) => (
            <li key={`${c.celular}-${i}`} className="py-2 flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="text-gray-100 truncate">{c.nombre || "Sin nombre"}</p>
                <p className="text-[11px] text-gray-500">{fechaCorta(c.fecha)} · {c.grupo}</p>
              </div>
              {c.celular ? <a href={`tel:${c.celular.replace(/\s/g, "")}`} className="text-emerald-400 whitespace-nowrap">{c.celular}</a> : <span className="text-gray-600">Sin celular</span>}
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

function Grupos({ tasa, personasPorGrupo, onGuardar, guardando, errorGuardar }) {
  const [borrador, setBorrador] = useState({});
  const valor = (g) => borrador[g] ?? (personasPorGrupo[g] ?? "");
  const guardar = (g) => {
    if (borrador[g] === undefined) return;
    const n = parseInt(borrador[g], 10);
    const actual = personasPorGrupo[g];
    if ((Number.isFinite(n) && n > 0 ? n : undefined) === actual) return setBorrador(({ [g]: _, ...resto }) => resto);
    onGuardar(g, Number.isFinite(n) && n > 0 ? n : null).then(() => setBorrador(({ [g]: _, ...resto }) => resto));
  };
  return (
    <Seccion titulo="Grupos y tasa de respuesta" icon={UsersRound} total={tasa.grupos.length}>
      <div className="overflow-x-auto">
        <table className="table-dark">
          <thead><tr><th>Grupo</th><th>Plan</th><th>Visita</th><th className="text-right">Respuestas</th><th>Personas en el grupo</th><th className="text-right">Tasa</th></tr></thead>
          <tbody>
            {tasa.grupos.map((g) => (
              <tr key={g.grupo}>
                <td className="text-gray-100">{g.grupo}</td>
                <td className="text-gray-400 whitespace-nowrap">{g.plan}</td>
                <td className="text-gray-400 whitespace-nowrap">{g.desde === g.hasta ? fechaCorta(g.desde) : `${fechaCorta(g.desde)} – ${fechaCorta(g.hasta)}`}</td>
                <td className="text-right text-white">{g.respuestas}</td>
                <td className="min-w-[7rem]">
                  <input type="number" min="1" inputMode="numeric" placeholder="Opcional" value={valor(g.grupo)} disabled={guardando}
                    onChange={(e) => setBorrador((b) => ({ ...b, [g.grupo]: e.target.value }))}
                    onBlur={() => guardar(g.grupo)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    className="!py-1.5 !px-3" aria-label={`Personas en el grupo ${g.grupo}`} />
                </td>
                <td className="text-right text-white whitespace-nowrap">{g.tasa === null ? "—" : fmt(g.tasa, " %")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {errorGuardar && <p className="text-xs text-red-400 mt-2">{errorGuardar}</p>}
      <p className="text-[11px] text-gray-500 mt-2">Escribe cuántas personas venían en el grupo para calcular la tasa de respuesta. Se guarda en la nube.</p>
    </Seccion>
  );
}

export default function EncuestasPage() {
  const { usuario } = useAuth();
  const precios = usePrecios();
  const [pestañas, setPestañas] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState({ plan: "", grupo: "", desde: "", hasta: "" });
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState("");

  const personasPorGrupo = useMemo(
    () => precios?.filas?.find((f) => f.clave === CLAVE_GRUPOS)?.valor || {},
    [precios?.filas],
  );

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

  const guardarPersonas = async (grupo, n) => {
    if (!precios?.guardar) return;
    setGuardando(true);
    setErrorGuardar("");
    try {
      const valor = { ...personasPorGrupo };
      if (n) valor[grupo] = n; else delete valor[grupo];
      await precios.guardar(CLAVE_GRUPOS, valor, usuario?.nombre);
    } catch (e) {
      setErrorGuardar(`No se guardó: ${e.message}`);
    } finally {
      setGuardando(false);
    }
  };

  const todas = useMemo(() => parsearEncuestas(pestañas || []), [pestañas]);
  const grupos = useMemo(() => [...new Set(todas.filter((r) => !filtro.plan || r.plan === filtro.plan).map((r) => r.grupo))].sort(), [todas, filtro.plan]);
  const respuestas = useMemo(() => filtrarRespuestas(todas, filtro), [todas, filtro]);
  const r = useMemo(() => resumirEncuestas(respuestas, personasPorGrupo), [respuestas, personasPorGrupo]);
  const set = (k, v) => setFiltro((f) => ({ ...f, [k]: v, ...(k === "plan" ? { grupo: "" } : {}) }));

  // Tarjeta de una pregunta que puede no estar en el formulario
  const tarjeta = (clave, valor, props) => (r.preguntado[clave]
    ? { value: valor, ...props }
    : { value: NO_PREGUNTO, sub: "Pasa el cursor para ver cómo", title: COMO_AGREGAR[clave], colorVariant: "sky", icon: props.icon });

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

  const tasaTotal = r.tasa.total;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Encuestas"
        subtitle={`Satisfacción de los visitantes · ${todas.length} respuestas en total`}
        action={
          <div className="flex gap-2 sm:justify-end">
            <button onClick={cargar} disabled={cargando} className="btn-secondary text-xs flex items-center gap-1.5">
              <RefreshCw className={`w-3.5 h-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar
            </button>
            <ExportButton filas={filasResumenCSV(r)} nombreArchivo={`encuestas_resumen_${new Date().toISOString().slice(0, 10)}.csv`} etiqueta="Resumen CSV" />
          </div>
        }
      />

      {/* Filtros */}
      <div className="glass-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="block">
          <span className="text-xs text-gray-400 uppercase tracking-wide mb-1 block">Plan</span>
          <select value={filtro.plan} onChange={(e) => set("plan", e.target.value)}>
            <option value="">Todos los planes</option>
            {PLANES.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-gray-400 uppercase tracking-wide mb-1 block">Grupo</span>
          <select value={filtro.grupo} onChange={(e) => set("grupo", e.target.value)}>
            <option value="">Todos los grupos</option>
            {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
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
        <EmptyState icon={ClipboardCheck} title="Sin respuestas" message={todas.length ? "No hay respuestas con estos filtros. Prueba con otro plan, grupo o rango de fechas." : "La hoja está conectada pero todavía nadie ha respondido."} />
      ) : (
        <>
          {/* Tarjetas */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <MetricCard label="NPS" {...tarjeta("nps", fmt(r.nps), { sub: `${r.promotores} prom. · ${r.detractores} detr.`, icon: Smile, colorVariant: r.nps === null || r.nps >= 50 ? "earth" : r.nps >= 0 ? "bark" : "danger" })} />
            <MetricCard label="Satisfacción" {...tarjeta("satisfaccion", fmt(r.satisfaccion, " / 10"), { sub: "Promedio", icon: ClipboardCheck, colorVariant: "sky" })} />
            <MetricCard label="Respuestas" value={r.respuestas}
              sub={tasaTotal.tasa === null ? "Agrega las personas del grupo" : `Tasa ${fmt(tasaTotal.tasa, " %")} (${tasaTotal.respuestas} de ${tasaTotal.personas})`}
              title={tasaTotal.tasa === null ? "Escribe cuántas personas venían en cada grupo (tabla de abajo) para ver la tasa de respuesta." : undefined}
              icon={Users} colorVariant="earth" />
            <MetricCard label="Promesa cumplida" {...tarjeta("promesa", fmt(r.promesa, " %"), { sub: '"Sí, todo"', icon: BadgeCheck, colorVariant: "bark" })} />
            <MetricCard label="Volvería" className="col-span-2 lg:col-span-1" {...tarjeta("volver", fmt(r.volveria, " %"), { sub: r.preguntado.whatsapp ? `WhatsApp: ${fmt(r.whatsapp, " %")}` : undefined, icon: Repeat, colorVariant: "earth" })} />
          </div>

          {/* Rankings por categoría */}
          {r.categorias.length ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {r.categorias.map((c) => <Ranking key={c.id} categoria={c} resumenAliados={r.resumenAliados} />)}
              {r.resumenAliados && !r.categorias.some((c) => c.id === "aliados") && (
                <Ranking categoria={{ id: "aliados", nombre: "Aliados y recorridos externos", items: [] }} resumenAliados={r.resumenAliados} />
              )}
            </div>
          ) : <Seccion titulo="Calificaciones"><Vacio>Este formulario no tiene preguntas de calificación.</Vacio></Seccion>}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Estaciones favoritas */}
            <Seccion titulo="Lo que más disfrutaron" icon={Star}>
              {!r.favoritas.length ? <Vacio>Sin datos en este filtro.</Vacio> : <Barras lista={r.favoritas} campo="estacion" color="bg-emerald-500" />}
            </Seccion>
            {/* Canales */}
            <Seccion titulo="¿Cómo supieron de Earth Park?">
              {!r.preguntado.canal ? <p className="text-sm text-gray-400" title={COMO_AGREGAR.canal}>{NO_PREGUNTO}. <span className="text-gray-500">{COMO_AGREGAR.canal}</span></p>
                : !r.canales.length ? <Vacio>Sin datos.</Vacio> : <Barras lista={r.canales} campo="canal" />}
            </Seccion>
          </div>

          {/* Testimonios para redes */}
          <Seccion titulo="Testimonios para redes" icon={Quote} total={r.testimonios.length}>
            {!r.testimonios.length ? <Vacio>Nadie dejó un testimonio en este filtro.</Vacio> : (
              <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {r.testimonios.map((t, i) => (
                  <li key={i} className="rounded-xl bg-white/5 p-3 text-sm">
                    <p className="text-gray-100">“{t.texto}”</p>
                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px]">
                      <span className="text-gray-400">— {t.nombreCorto} · {fechaCorta(t.fecha)} · {t.grupo}</span>
                      {t.autorizaImagenes
                        ? <span className="text-emerald-400 flex items-center gap-1 whitespace-nowrap"><Camera className="w-3 h-3" />Autorizó imágenes</span>
                        : <span className="text-gray-500 whitespace-nowrap">Sin autorización de imágenes</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Seccion>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Qué mejorar */}
            <Seccion titulo="Qué mejorar" icon={Wrench} total={r.mejorar.length}>
              {!r.mejorar.length ? <Vacio>Nadie dejó sugerencias en este filtro.</Vacio> : (
                <ul className="space-y-2 max-h-[28rem] overflow-y-auto">
                  {r.mejorar.map((t, i) => <li key={i} className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-3 text-sm"><Meta t={t} /><p className="text-gray-200">{t.texto}</p></li>)}
                </ul>
              )}
            </Seccion>
            {/* Comentarios para aliados */}
            <Seccion titulo="Comentarios para aliados" icon={Handshake} total={r.aliados.reduce((a, x) => a + x.comentarios.length, 0)}>
              {!r.aliados.length ? <Vacio>Sin comentarios para aliados en este filtro.</Vacio> : (
                <div className="space-y-3 max-h-[28rem] overflow-y-auto">
                  {r.aliados.map((a) => (
                    <div key={a.aliado}>
                      <p className="text-xs font-semibold text-emerald-300 mb-1">{a.aliado} <span className="text-gray-500 font-normal">({a.comentarios.length})</span></p>
                      <ul className="space-y-2">{a.comentarios.map((t, i) => <li key={i} className="rounded-xl bg-white/5 p-3 text-sm"><Meta t={t} /><p className="text-gray-200">{t.texto}</p></li>)}</ul>
                    </div>
                  ))}
                </div>
              )}
            </Seccion>
          </div>

          {/* Otros comentarios */}
          <Seccion titulo="Comentarios" icon={MessageSquare} total={r.comentarios.length}>
            {!r.comentarios.length ? <Vacio>Nadie dejó comentarios en este filtro.</Vacio> : (
              <ul className="space-y-2 max-h-[28rem] overflow-y-auto">
                {r.comentarios.map((t, i) => (
                  <li key={i} className="rounded-xl bg-white/5 p-3 text-sm">
                    <Meta t={t} />
                    <p className="text-gray-200"><span className="text-sky-400">{t.pregunta}:</span> {t.texto}</p>
                  </li>
                ))}
              </ul>
            )}
          </Seccion>

          <Grupos tasa={r.tasa} personasPorGrupo={personasPorGrupo} onGuardar={guardarPersonas} guardando={guardando} errorGuardar={errorGuardar} />

          {/* Contactos: datos personales, solo con la sesión iniciada y fuera del CSV */}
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

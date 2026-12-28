// Postvisita: lo que hay que hacer después de cada visita (encuesta, agradecimiento, informe interno, recordatorio,
// llamadas y oferta de regreso). Todo se guarda en la reserva (datos.postvisita). La app nunca envía nada:
// arma el texto, lo copias o abres WhatsApp, y "Ya lo envié" guarda la fecha.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { HeartHandshake, ClipboardList, MessageCircle, Copy, Check, ExternalLink, AlertTriangle, Phone, Plus, X, Loader2, FileText } from "lucide-react";
import { useReservas } from "../../compartido/contexto/ReservasContext";
import { usePrecios } from "../../compartido/contexto/PreciosContext";
import { useAuth } from "../../compartido/contexto/AuthContext";
import PageHeader from "../../compartido/componentes/PageHeader";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { cargarEmpresa } from "../comercial/datos";
import { completarEmpresa } from "../comercial/empresa";
import { parsearEncuestas, normalizar } from "../encuestas/calculo";
import { cargarCotizacion, crearEncuesta, leerPestañas } from "./datos";
import {
  hoyColombia, pendientesPostvisita, accionesDe, nombrePestaña, planCorto, planLargo, fechaLarga, tieneHospedaje, telefonoDe, enlaceWa,
  mensajeAgradecimiento, mensajeRecordatorio, mensajeRegreso, faltantes, experienciasDeCotizacion, preguntasEncuesta, resultadosReserva,
} from "./calculo";

const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";
const etiqueta = "text-xs text-gray-400 mb-1 block";
const CLAVE_GRUPOS = "encuestas_grupos";

const ESTADO = {
  hoy: { texto: "Toca hoy", clase: "bg-lime-400/15 text-lime-300 border-lime-400/40" },
  vencida: { texto: "Atrasada", clase: "bg-amber-400/15 text-amber-300 border-amber-400/40" },
  futura: { texto: "Más adelante", clase: "bg-white/5 text-gray-400 border-white/10" },
  hecha: { texto: "Hecha", clase: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  no_aplica: { texto: "No aplica", clase: "bg-white/5 text-gray-500 border-white/10" },
};

export default function PostvisitaPage() {
  const { state } = useReservas();
  const [params, setParams] = useSearchParams();
  const hoy = hoyColombia();
  const lista = useMemo(() => pendientesPostvisita(state.reservas, hoy), [state.reservas, hoy]);
  const elegidaId = params.get("reserva_id") || "";
  const elegida = state.reservas.find((r) => r.reserva_id === elegidaId);
  const elegir = (id) => setParams(id ? { reserva_id: id } : {});

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader title="Postvisita" subtitle="Encuesta, agradecimiento, informe y regreso de las visitas de los últimos 60 días" />
      <div className="grid lg:grid-cols-[340px_1fr] gap-4 items-start">
        <div className={`space-y-2 ${elegida ? "hidden lg:block" : ""}`}>
          {!lista.length && <p className="glass-card p-6 text-sm text-gray-400 text-center">No hay visitas terminadas en los últimos 60 días.</p>}
          {lista.map(({ reserva: r, dias, paraHoy, vencidas }) => (
            <button key={r.reserva_id} onClick={() => elegir(r.reserva_id)}
              className={`glass-card-hover w-full text-left p-3 ${r.reserva_id === elegidaId ? "!border-lime-400/60" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-white truncate">{r.cliente}</p>
                {paraHoy > 0 && <span className="text-[11px] px-2 py-0.5 rounded-full border bg-lime-400/15 text-lime-300 border-lime-400/40 flex-shrink-0">{paraHoy} hoy</span>}
              </div>
              <p className="text-xs text-gray-400">{planCorto(r.plan)} · salió {dias === 0 ? "hoy" : dias === 1 ? "ayer" : `hace ${dias} días`} · {r.total_personas} personas</p>
              {vencidas > 0 && <p className="text-[11px] text-amber-300 mt-0.5">{vencidas} atrasada{vencidas > 1 ? "s" : ""}</p>}
            </button>
          ))}
        </div>
        {elegida ? <Detalle key={elegida.reserva_id} reserva={elegida} hoy={hoy} onVolver={() => elegir("")} />
          : <div className="hidden lg:block glass-card p-8 text-center text-sm text-gray-500">Elige una visita de la lista.</div>}
      </div>
    </div>
  );
}

function Detalle({ reserva, hoy, onVolver }) {
  const { state, dispatch } = useReservas();
  const precios = usePrecios();
  const { usuario } = useAuth();
  const pv = reserva.postvisita || {};
  const [cot, setCot] = useState(null);
  const [empresa, setEmpresa] = useState(completarEmpresa({}));
  const [respuestas, setRespuestas] = useState(null); // de la pestaña de esta reserva
  const [pestañas, setPestañas] = useState([]);
  const [errorRes, setErrorRes] = useState("");
  const [aviso, setAviso] = useState("");

  useEffect(() => { cargarCotizacion(reserva).then(setCot); cargarEmpresa().then((d) => setEmpresa(completarEmpresa(d || {}))); }, [reserva.reserva_id]); // eslint-disable-line react-hooks/exhaustive-deps
  const pestaña = pv.encuesta?.pestaña;
  useEffect(() => {
    leerPestañas().then((ps) => {
      setPestañas(ps.map((p) => p.titulo));
      if (pestaña) setRespuestas(parsearEncuestas(ps.filter((p) => normalizar(p.titulo) === normalizar(pestaña))));
    }).catch((e) => setErrorRes(e.message));
  }, [pestaña]);

  const guardar = (parche) => dispatch({ type: "UPDATE_RESERVA", payload: { ...reserva, postvisita: { ...pv, ...parche } } });
  const avisar = (t) => { setAviso(t); setTimeout(() => setAviso(""), 2500); };
  const telefono = telefonoDe(reserva, cot);
  const res = resultadosReserva(respuestas || [], reserva.total_personas);
  const acciones = accionesDe(reserva, hoy, { respuestas: res.respuestas, bajas: res.bajas });
  const egresosReales = state.egresos.filter((e) => e.reserva_id === reserva.reserva_id).reduce((s, e) => s + (Number(e.valor_cop) || 0), 0);

  return (
    <div className="space-y-4 min-w-0">
      <div className="glass-card p-4 sm:p-5">
        <button onClick={onVolver} className="lg:hidden text-xs text-gray-400 mb-2">← Volver a la lista</button>
        <h2 className="font-display text-xl font-bold text-white">{reserva.cliente}</h2>
        <p className="text-sm text-gray-400">{planCorto(reserva.plan)} · {reserva.fecha_inicio} → {reserva.fecha_fin} · {reserva.total_personas} personas</p>
        <Telefono reserva={reserva} telefono={telefono} />
        <div className="grid sm:grid-cols-2 gap-2 mt-3">
          {acciones.map((a) => (
            <div key={a.id} className={`rounded-xl border px-3 py-2 text-sm ${ESTADO[a.estado].clase}`}>
              <p className="font-semibold">{a.titulo}</p>
              <p className="text-[11px] opacity-80">{ESTADO[a.estado].texto} · {a.desde === a.hasta ? a.fecha : `${a.fecha} a ${a.fechaLimite}`}{a.hechaEl ? ` · hecho el ${a.hechaEl}` : ""}</p>
            </div>
          ))}
        </div>
        {aviso && <p className="text-sm text-lime-300 mt-2">{aviso}</p>}
      </div>

      <Encuesta reserva={reserva} cot={cot} pv={pv} pestañas={pestañas} guardar={guardar} avisar={avisar} precios={precios} usuario={usuario} />

      <Mensajes reserva={reserva} pv={pv} telefono={telefono} empresa={empresa} guardar={guardar} avisar={avisar} hoy={hoy} />

      <Resultados res={res} cargando={pestaña && respuestas === null && !errorRes} error={errorRes} pv={pv} guardar={guardar} hoy={hoy} tieneEncuesta={!!pestaña} />

      <Informe reserva={reserva} pv={pv} guardar={guardar} res={res} egresosReales={egresosReales} hoy={hoy} />
    </div>
  );
}

function Telefono({ reserva, telefono }) {
  const { dispatch } = useReservas();
  const [valor, setValor] = useState("");
  if (telefono) return <p className="text-sm text-gray-300 mt-1 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> {telefono}</p>;
  return (
    <div className="flex gap-2 mt-2">
      <input className={campo} inputMode="tel" placeholder="WhatsApp del cliente (no está en la reserva)" value={valor} onChange={(e) => setValor(e.target.value)} />
      <button disabled={!valor.trim()} onClick={() => dispatch({ type: "UPDATE_RESERVA", payload: { ...reserva, cliente_telefono: valor.trim() } })} className="btn-secondary text-sm disabled:opacity-40">Guardar</button>
    </div>
  );
}

function Seccion({ titulo, icono: Icono, children, derecha }) {
  return (
    <section className="glass-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-bold text-lime-300 uppercase tracking-wide flex items-center gap-2"><Icono className="w-4 h-4" /> {titulo}</h3>
        {derecha}
      </div>
      {children}
    </section>
  );
}

// ── 5.1 Encuesta ──
function Encuesta({ reserva, cot, pv, pestañas, guardar, avisar, precios, usuario }) {
  const [vista, setVista] = useState(null); // { experiencias: [], aliados: [], hospedaje, pestaña }
  const [nueva, setNueva] = useState("");
  const [nuevoAliado, setNuevoAliado] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [manual, setManual] = useState(null); // { url, pestaña }

  const abrir = () => setVista({
    experiencias: experienciasDeCotizacion(cot),
    aliados: [],
    hospedaje: tieneHospedaje(reserva),
    pestaña: nombrePestaña(reserva, pestañas),
  });

  // Personas del grupo en parametros.encuestas_grupos, sin borrar los demás grupos
  const guardarGrupo = async (nombre) => {
    if (!precios?.guardar) return;
    const actual = precios.filas?.find((f) => f.clave === CLAVE_GRUPOS)?.valor || {};
    await precios.guardar(CLAVE_GRUPOS, { ...actual, [nombre]: Number(reserva.total_personas) || 0 }, usuario?.nombre);
  };

  const crear = async () => {
    setOcupado(true); setError("");
    try {
      const preguntas = preguntasEncuesta({ hospedaje: vista.hospedaje, experiencias: vista.experiencias, aliados: vista.aliados });
      const r = await crearEncuesta({ reserva_id: reserva.reserva_id, titulo: `Encuesta Earth Park · ${vista.pestaña}`, pestaña: vista.pestaña, preguntas });
      guardar({ encuesta: { url: r.url, url_editar: r.url_editar, pestaña: r.pestaña, creada: hoyColombia() } });
      await guardarGrupo(r.pestaña).catch(() => {});
      setVista(null);
      avisar(r.ya_existia ? "La encuesta ya existía: se recuperó el enlace" : "Encuesta creada");
    } catch (e) {
      setError(`${e.message}. Si el servidor aún no está listo, pega el enlace y el nombre de la pestaña a mano.`);
      setManual({ url: "", pestaña: vista.pestaña });
    } finally { setOcupado(false); }
  };

  const guardarManual = async () => {
    if (!manual.url.trim() || !manual.pestaña.trim()) return setError("Escribe el enlace y el nombre de la pestaña.");
    guardar({ encuesta: { url: manual.url.trim(), pestaña: manual.pestaña.trim(), creada: hoyColombia(), manual: true } });
    await guardarGrupo(manual.pestaña.trim()).catch(() => {});
    setManual(null); setVista(null); setError("");
    avisar("Encuesta guardada");
  };

  const lista = (k) => vista[k];
  const cambiarLista = (k, l) => setVista({ ...vista, [k]: l });

  return (
    <Seccion titulo="Encuesta" icono={ClipboardList}>
      {pv.encuesta?.url ? (
        <div className="text-sm space-y-1">
          <p className="text-gray-300">Pestaña: <b className="text-white">{pv.encuesta.pestaña}</b></p>
          <a href={pv.encuesta.url} target="_blank" rel="noreferrer" className="text-sky-300 inline-flex items-center gap-1 break-all">{pv.encuesta.url} <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" /></a>
          {pv.encuesta.url_editar && <p><a href={pv.encuesta.url_editar} target="_blank" rel="noreferrer" className="text-xs text-gray-400 underline">Editar el formulario</a></p>}
        </div>
      ) : !vista ? (
        <button onClick={abrir} className="btn-primary text-sm">Generar encuesta</button>
      ) : (
        <div className="space-y-3">
          <label className="block"><span className={etiqueta}>Nombre de la pestaña de respuestas</span>
            <input className={campo} value={vista.pestaña} maxLength={100} onChange={(e) => setVista({ ...vista, pestaña: e.target.value })} /></label>
          <label className="flex items-center gap-2 text-sm text-gray-200">
            <input type="checkbox" className="w-4 h-4 accent-lime-400" checked={vista.hospedaje} onChange={(e) => setVista({ ...vista, hospedaje: e.target.checked })} />
            Preguntar por el hospedaje (habitación, cama, limpieza, baño y entorno)
          </label>
          {[["experiencias", "Experiencias (de la cotización)", nueva, setNueva], ["aliados", "Preguntas de aliados", nuevoAliado, setNuevoAliado]].map(([k, titulo, valor, setValor]) => (
            <div key={k}>
              <span className={etiqueta}>{titulo}</span>
              <div className="space-y-1.5">
                {lista(k).map((x, i) => (
                  <div key={i} className="flex gap-2">
                    <input className={campo} value={x} onChange={(e) => cambiarLista(k, lista(k).map((y, j) => (j === i ? e.target.value : y)))} />
                    <button onClick={() => cambiarLista(k, lista(k).filter((_, j) => j !== i))} className="p-2 text-gray-400 hover:text-red-400" aria-label="Quitar"><X className="w-4 h-4" /></button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input className={campo} value={valor} placeholder={k === "aliados" ? "Ej.: Recorrido en lancha del aliado" : "Agregar experiencia"} onChange={(e) => setValor(e.target.value)} />
                  <button onClick={() => { if (valor.trim()) { cambiarLista(k, [...lista(k), valor.trim()]); setValor(""); } }} className="btn-secondary !px-3" aria-label="Agregar"><Plus className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          ))}
          <p className="text-[11px] text-gray-500">{preguntasEncuesta(vista).length} preguntas. Si no hay experiencias, esa cuadrícula no se incluye.</p>
          {error && <p className="text-xs text-amber-300">{error}</p>}
          {manual && (
            <div className="grid sm:grid-cols-2 gap-2">
              <input className={campo} placeholder="Enlace para responder (https://…)" value={manual.url} onChange={(e) => setManual({ ...manual, url: e.target.value })} />
              <input className={campo} placeholder="Nombre de la pestaña" value={manual.pestaña} onChange={(e) => setManual({ ...manual, pestaña: e.target.value })} />
              <button onClick={guardarManual} className="btn-secondary text-sm sm:col-span-2">Guardar enlace a mano</button>
            </div>
          )}
          <div className="flex gap-2 justify-end">
            <button onClick={() => { setVista(null); setManual(null); setError(""); }} className="btn-secondary text-sm">Cancelar</button>
            {!manual && <button onClick={() => setManual({ url: "", pestaña: vista.pestaña })} className="btn-secondary text-sm">Ya la tengo</button>}
            <button onClick={crear} disabled={ocupado || !vista.pestaña.trim()} className="btn-primary text-sm flex items-center gap-1.5 disabled:opacity-50">
              {ocupado && <Loader2 className="w-4 h-4 animate-spin" />} Crear encuesta
            </button>
          </div>
        </div>
      )}
    </Seccion>
  );
}

// ── 5.2 Mensajes ──
function Mensajes({ reserva, pv, telefono, empresa, guardar, avisar, hoy }) {
  const [tipo, setTipo] = useState("agradecimiento");
  const [campos, setCampos] = useState(() => ({ grupo: reserva.cliente, nombre: String(reserva.cliente || "").replace(/^(familia|grupo)\s+/i, ""), ...(pv.campos || {}) }));
  const [editado, setEditado] = useState({}); // texto cambiado a mano, por tipo
  const set = (k, v) => { setCampos((c) => ({ ...c, [k]: v })); setEditado((e) => ({ ...e, [tipo]: undefined })); };
  const guardarCampos = () => guardar({ campos });

  const enlaces = empresa.postvisita || {};
  const generado = {
    agradecimiento: mensajeAgradecimiento({
      ...campos, fecha: fechaLarga(reserva.fecha_inicio), experiencia: planLargo(reserva.plan), personas: reserva.total_personas,
      encuesta: pv.encuesta?.url, resena: enlaces.resena_google, instagram: enlaces.instagram, tiktok: enlaces.tiktok, facebook: enlaces.facebook,
    }),
    recordatorio: mensajeRecordatorio({ nombre: campos.nombre, encuesta: pv.encuesta?.url }),
    regreso: mensajeRegreso(campos),
  }[tipo];
  const texto = editado[tipo] ?? generado;
  const pendientes = faltantes(texto);

  const confirmarSiFalta = () => !pendientes.length || window.confirm(`Todavía falta llenar: ${pendientes.join(", ")}. ¿Lo copias así?`);
  const copiar = async () => {
    if (!confirmarSiFalta()) return;
    try { await navigator.clipboard.writeText(texto); avisar("Mensaje copiado"); } catch { avisar("No se pudo copiar"); }
    guardarCampos();
  };
  const abrirWa = () => {
    if (!confirmarSiFalta()) return;
    guardarCampos();
    window.open(enlaceWa(telefono, texto), "_blank", "noopener");
  };
  const enviado = () => { guardar({ campos, enviados: { ...(pv.enviados || {}), [tipo]: hoy } }); avisar("Quedó marcado como enviado"); };

  // Se llama como función (no como componente) para que el campo no pierda el foco al escribir
  const cmp = (k, label, placeholder) => (
    <label key={k} className="block"><span className={etiqueta}>{label}</span>
      <input className={campo} value={campos[k] || ""} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} onBlur={guardarCampos} /></label>
  );

  return (
    <Seccion titulo="Mensajes" icono={MessageCircle}>
      <div className="flex gap-2 overflow-x-auto pb-2 mb-2">
        {[["agradecimiento", "Agradecimiento"], ["recordatorio", "Recordatorio"], ["regreso", "Regreso"]].map(([k, v]) => (
          <button key={k} onClick={() => setTipo(k)} className={`flex-shrink-0 text-sm px-3 py-1.5 rounded-full border ${tipo === k ? "border-lime-400 text-lime-300 bg-lime-400/10" : "border-white/10 text-gray-400"}`}>
            {v}{pv.enviados?.[k] ? " ✓" : ""}
          </button>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        {tipo === "agradecimiento" && <>
          {cmp("grupo", "Grupo o familia")}
          {cmp("drive", "Carpeta de fotos en Drive", "https://drive.google.com/…")}
          {cmp("organizador", "Organizador (opcional)")}
          {cmp("organizador_hizo", "Qué hizo el organizador", "organizar el viaje")}
          {cmp("lider", "Líder (opcional)")}
          {cmp("lider_hizo", "Qué hizo el líder")}
          <div className="sm:col-span-2">{cmp("simbolo", "Símbolo que quedó en el parque (opcional)", "El árbol que sembraron… y cómo lo vamos a cuidar")}</div>
        </>}
        {tipo !== "agradecimiento" && cmp("nombre", "Nombre para el saludo")}
        {tipo === "regreso" && <>
          {cmp("beneficio_regreso", "Beneficio de regreso (lo escribes tú)")}
          {cmp("fecha_limite", "Válido hasta", "31 de marzo")}
          {cmp("beneficio_referido", "Beneficio para el referido (opcional)")}
          {cmp("beneficio_tu", "Beneficio para quien recomienda (opcional)")}
        </>}
      </div>
      {tipo === "agradecimiento" && !enlaces.resena_google && <p className="text-[11px] text-amber-300 mb-2">Falta el enlace de reseñas: ponlo en Precios → Empresa → Postvisita.</p>}
      {tipo === "recordatorio" && !pv.encuesta?.url && <p className="text-[11px] text-amber-300 mb-2">Primero genera la encuesta.</p>}
      {tipo === "regreso" && <p className="text-[11px] text-gray-500 mb-2">No ofrezcas beneficios a cambio de dejar una reseña.</p>}
      <textarea rows={tipo === "agradecimiento" ? 14 : 5} className={campo} value={texto} onChange={(e) => setEditado({ ...editado, [tipo]: e.target.value })} />
      {pendientes.length > 0 && <p className="text-xs text-amber-300 mt-1 flex items-start gap-1.5"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" /> Falta: {pendientes.join(", ")}</p>}
      <div className="flex gap-2 flex-wrap justify-end mt-3">
        <button onClick={copiar} className="btn-secondary text-sm flex items-center gap-1.5"><Copy className="w-4 h-4" /> Copiar</button>
        <button onClick={abrirWa} disabled={!telefono} className="btn-secondary text-sm flex items-center gap-1.5 disabled:opacity-40" title={telefono ? "" : "Falta el teléfono"}><MessageCircle className="w-4 h-4" /> Abrir WhatsApp</button>
        <button onClick={enviado} className="btn-primary text-sm flex items-center gap-1.5"><Check className="w-4 h-4" /> {pv.enviados?.[tipo] ? `Enviado el ${pv.enviados[tipo]}` : "Ya lo envié"}</button>
      </div>
    </Seccion>
  );
}

// ── 5.3 Resultados ──
function Resultados({ res, cargando, error, pv, guardar, hoy, tieneEncuesta }) {
  const marcar = (clave, v) => {
    const llamados = { ...(pv.llamados || {}) };
    if (v) llamados[clave] = hoy; else delete llamados[clave];
    guardar({ llamados });
  };
  return (
    <Seccion titulo="Resultados" icono={HeartHandshake}>
      {!tieneEncuesta ? <p className="text-sm text-gray-500">Cuando generes la encuesta, aquí verás las respuestas de este grupo.</p>
        : cargando ? <p className="text-sm text-gray-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Leyendo respuestas…</p>
        : error ? <p className="text-sm text-amber-300">No se pudieron leer las respuestas: {error}</p>
        : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Dato k="Respuestas" v={`${res.respuestas} de ${res.personas}`} />
              <Dato k="Satisfacción" v={res.satisfaccion == null ? "—" : `${res.satisfaccion}/10`} />
              <Dato k="Recomendaría" v={res.nps == null ? "—" : `${res.nps}/10`} />
            </div>
            {res.bajas.length > 0 && (
              <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 space-y-2">
                <p className="text-sm font-semibold text-red-300 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Llamar antes de 48 horas</p>
                {res.bajas.map((b) => (
                  <label key={b.clave} className="flex items-center gap-2 text-sm text-gray-200">
                    <input type="checkbox" className="w-4 h-4 accent-lime-400" checked={!!pv.llamados?.[b.clave]} onChange={(e) => marcar(b.clave, e.target.checked)} />
                    <span className="flex-1">{b.nombre}{b.celular ? ` · ${b.celular}` : ""} <span className="text-gray-400">({b.satisfaccion ?? "—"}/10 satisfacción · {b.nps ?? "—"}/10 recomendaría)</span></span>
                    <span className="text-[11px] text-gray-400">Ya lo llamamos</span>
                  </label>
                ))}
              </div>
            )}
            {res.comentarios.length > 0 && (
              <ul className="space-y-1.5">
                {res.comentarios.map((c, i) => <li key={i} className="text-sm text-gray-300 bg-black/20 rounded-lg px-3 py-2">“{c}”</li>)}
              </ul>
            )}
            <p className="text-[11px] text-gray-500">Los nombres y teléfonos se leen de la hoja; no se guardan en la reserva.</p>
          </div>
        )}
    </Seccion>
  );
}

const Dato = ({ k, v }) => (
  <div className="rounded-xl bg-black/20 p-2"><p className="text-[11px] text-gray-400">{k}</p><p className="text-base font-bold text-white">{v}</p></div>
);

// ── Informe interno ──
function Informe({ reserva, pv, guardar, res, egresosReales, hoy }) {
  const [inf, setInf] = useState(() => ({ bien: "", fallo: "", mejora: "", responsable: "", fecha: "", ...(pv.informe || {}) }));
  const set = (k, v) => setInf((x) => ({ ...x, [k]: v }));
  const cotizado = Number(reserva.costo_operativo_estimado) || 0;
  const diferencia = egresosReales - cotizado;
  const guardarInforme = (hecho) => guardar({ informe: { ...inf, hecho: hecho ?? inf.hecho, fecha_hecho: hecho ? hoy : inf.fecha_hecho, satisfaccion: res.satisfaccion, costo_real: egresosReales, costo_cotizado: cotizado } });
  return (
    <Seccion titulo="Informe interno" icono={FileText}>
      <div className="grid grid-cols-3 gap-2 text-center mb-3">
        <Dato k="Satisfacción" v={res.satisfaccion == null ? "—" : `${res.satisfaccion}/10`} />
        <Dato k="Costo real" v={formatCOP(egresosReales)} />
        <Dato k="Cotizado" v={formatCOP(cotizado)} />
      </div>
      {cotizado > 0 && egresosReales > 0 && (
        <p className={`text-xs mb-3 ${diferencia > 0 ? "text-amber-300" : "text-lime-300"}`}>
          {diferencia > 0 ? `Costó ${formatCOP(diferencia)} más de lo cotizado.` : `Costó ${formatCOP(-diferencia)} menos de lo cotizado.`}
        </p>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block"><span className={etiqueta}>Qué salió bien</span><textarea rows={3} className={campo} value={inf.bien} onChange={(e) => set("bien", e.target.value)} onBlur={() => guardarInforme()} /></label>
        <label className="block"><span className={etiqueta}>Qué falló</span><textarea rows={3} className={campo} value={inf.fallo} onChange={(e) => set("fallo", e.target.value)} onBlur={() => guardarInforme()} /></label>
        <label className="block sm:col-span-2"><span className={etiqueta}>Una mejora</span><input className={campo} value={inf.mejora} onChange={(e) => set("mejora", e.target.value)} onBlur={() => guardarInforme()} /></label>
        <label className="block"><span className={etiqueta}>Responsable</span><input className={campo} value={inf.responsable} onChange={(e) => set("responsable", e.target.value)} onBlur={() => guardarInforme()} /></label>
        <label className="block"><span className={etiqueta}>Para cuándo</span><input type="date" className={campo} value={inf.fecha} onChange={(e) => set("fecha", e.target.value)} onBlur={() => guardarInforme()} /></label>
      </div>
      <div className="flex justify-end mt-3">
        <button onClick={() => guardarInforme(!pv.informe?.hecho)} className={pv.informe?.hecho ? "btn-secondary text-sm" : "btn-primary text-sm"}>
          {pv.informe?.hecho ? `Hecho el ${pv.informe.fecha_hecho || ""} · reabrir` : "Marcar informe como hecho"}
        </button>
      </div>
    </Seccion>
  );
}

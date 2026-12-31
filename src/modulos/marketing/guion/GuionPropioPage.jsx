// Video con guion propio: pegas un guion (tiempos, locución, texto en pantalla), eliges fotos reales
// para cada escena, se genera la voz, se agrega música y se descarga en 9:16 y 16:9.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Play, Pause, Mic, Music, Download, Plus, Trash2, Wand2, Save, FileText, X, ImagePlus, Loader2, Film, Scissors, Send, Volume2 } from "lucide-react";
import { createPortal } from "react-dom";
import { listarVoces, generarVoz, contextoAudio } from "../animado/voz";
import { exportarVideo } from "../animado/exportar";
import { extraerObjetoJSON, llamarClaudeStream } from "../agente/agenteApi";
import { MODELO_CLAUDE } from "../../../configuracion/modelosIA";
import { useAgenteHistorial } from "../agente/useAgenteHistorial";
import ElegirFoto from "../../comercial/ElegirFoto";
import ExploradorDrive from "../comun/ExploradorDrive";
import { urlFoto, cargarEmpresa } from "../../comercial/datos";
import { completarEmpresa } from "../../comercial/empresa";
import { armarLinea, vozVigente, aReloj, aSegundos, normalizarMedio, tiempoEnClip, tiempoPorMedio, revisarTramo, velocidadClip, insertarEscena } from "./linea";
import { subirVideo, cargarVideo, prepararVideos, planosVisibles, urlVideo } from "./medios";
import { dibujarFrameGuion, FORMATOS, POSICIONES, BANNER_INICIAL, textoBanner } from "./motorGuion";
import { mezclar, leerMusica, audioDeVideo } from "./audio";
import { promptOrdenarGuion, promptGuionDelPlan } from "./guionPrompt";
import { respetarGancho, estaVacio } from "./desdePlan";
import { leerPieza, buscarTrabajo, marcarEnProduccion } from "./piezaPlan";
import ElegirPortada from "../oficina/ElegirPortada";
import { enviarALu, captionCompleto } from "../oficina/instagram";
import { SISTEMA_AGENTE } from "../agente/agentePrompts";
import { normalizarTomas } from "../../../compartido/utilidades/origenReservas";
import { guardarTomasEnPlan, crearPiezaConTomas } from "../tomas/datosTomas";
import { PROMO_HOLLYWOOD, PROYECTO_VACIO } from "./plantillas";

const WORKER_URL = import.meta.env.VITE_WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev";
const MODEL = MODELO_CLAUDE;
const BASE = import.meta.env.BASE_URL || "/";
const MODO = "guion_propio";
const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-lg px-2.5 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";
const leer = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const escribir = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

async function cargarImagen(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Imagen ${r.status}`);
  return createImageBitmap(await r.blob());
}

export default function GuionPropioPage() {
  // Si se abrió desde el plan de la Oficina (?plan=<id>) o desde un guion de Videos cinematográficos (?cine=<id>), se sigue con eso
  const [params] = useSearchParams();
  const planParam = params.get("plan");
  const cineParam = params.get("cine");
  const [proyecto, setProyecto] = useState(() => structuredClone(planParam || cineParam
    ? { ...PROYECTO_VACIO, titulo: params.get("tema") || PROYECTO_VACIO.titulo } : PROMO_HOLLYWOOD));
  const [formato, setFormato] = useState(leer("ep_guion_formato", "vertical"));
  const [voces, setVoces] = useState([]);
  const [vozId, setVozId] = useState(leer("ep_voz", ""));
  const [musica, setMusica] = useState(null); // { buffer, nombre }
  const [volumen, setVolumen] = useState(Number(leer("ep_guion_vol", "0.35")));
  const [subtitulos, setSubtitulos] = useState(leer("ep_guion_subs", "0") === "1");
  const [imagenes] = useState(() => new Map());
  const [videos] = useState(() => new Map()); // ref → { el, dur }
  const [eligiendoVideo, setEligiendoVideo] = useState(null); // índice de escena
  const [recortando, setRecortando] = useState(null); // { escena, k (null = nuevo), medio }
  const [versionImg, setVersionImg] = useState(0);
  const [base, setBase] = useState({ logo: null, mariposa: null, contacto: [] });
  const [t, setT] = useState(1.5);
  const [sonando, setSonando] = useState(false);
  const [ocupado, setOcupado] = useState(planParam || cineParam ? "plan" : "");
  const [progreso, setProgreso] = useState(0);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [eligiendo, setEligiendo] = useState(null); // índice de escena
  const [pegando, setPegando] = useState(false);
  const navigate = useNavigate();
  const [planId, setPlanId] = useState(planParam || null);
  const [pieza, setPieza] = useState(null); // fila de contenido_plan
  const [exportado, setExportado] = useState(null); // último video vertical, listo para Lu
  const [envio, setEnvio] = useState(null);
  const abrirTomas = async () => {
    try {
      let id = planId;
      if (!id) {
        if (!window.confirm("Este video no está en el plan. Se crea la pieza con su código EP y queda \"Por aprobar\" en la Oficina hasta que la apruebes. ¿Seguimos?")) return;
        id = (await crearPiezaConTomas({ tema: proyecto.titulo, tomas: proyecto.tomas })).id;
        setPlanId(id);
        // Queda guardado en el proyecto para no crear otra pieza la próxima vez que se abra
        const p = { ...proyecto, plan_id: id };
        setProyecto(p);
        await guardarProyecto(p, true);
      }
      navigate(`/marketing/tomas?plan=${id}`);
    } catch (e) { setError(`No se pudo abrir la lista de tomas: ${e.message}`); }
  };
  const [filaId, setFilaId] = useState(null);
  const canvasRef = useRef(null);
  const reproRef = useRef(null);
  const { items, guardar, actualizar, borrar } = useAgenteHistorial();
  const guardados = items.filter((i) => i.modo === MODO);

  useEffect(() => { escribir("ep_guion_formato", formato); }, [formato]);
  useEffect(() => { if (vozId) escribir("ep_voz", vozId); }, [vozId]);
  useEffect(() => { escribir("ep_guion_vol", String(volumen)); }, [volumen]);
  useEffect(() => { escribir("ep_guion_subs", subtitulos ? "1" : "0"); }, [subtitulos]);

  // Abrir lo que ya existe de la pieza: el proyecto guardado o, si no, el guion que se hizo en cine
  useEffect(() => {
    if (!planParam && !cineParam) return undefined;
    let vivo = true;
    setOcupado("plan");
    window.scrollTo({ top: 0 }); // se llega desde abajo de la Oficina: que se vea primero la pieza
    buscarTrabajo({ planId: planParam, origenId: cineParam, modo: MODO }).then(({ pieza: p, propio: fila, base: guionBase }) => {
      if (!vivo) return;
      setPieza(p);
      setPlanId(p?.id || null);
      if (fila) { setProyecto(structuredClone(fila.resultado)); setFilaId(fila.id); setAviso("Abrimos el video que ya tenías de esta pieza."); }
      else if (guionBase) { setProyecto(guionBase); setAviso("Trajimos el mismo guion que ya tenías. Elige las fotos o videos de cada escena."); }
      else if (p) setProyecto((x) => ({ ...x, titulo: p.tema || x.titulo }));
      else setError("No se encontró ese guion.");
    }).catch((e) => vivo && setError(`No se pudo abrir la pieza del plan: ${e.message}`))
      .finally(() => vivo && setOcupado(""));
    return () => { vivo = false; };
  }, [planParam, cineParam]);

  // Datos de la pieza cuando se abre un video guardado que ya estaba ligado al plan
  useEffect(() => {
    if (!planId || pieza?.id === planId) return undefined;
    let vivo = true;
    leerPieza(planId).then((p) => vivo && setPieza(p)).catch(() => {});
    return () => { vivo = false; };
  }, [planId, pieza]);

  // Si cambia algo que se ve o se oye, el video exportado ya no sirve
  useEffect(() => { setExportado(null); setEnvio(null); }, [proyecto.escenas, proyecto.cta, proyecto.posTexto, proyecto.posSubs, vozId, musica, volumen, subtitulos]);

  // Voces, logo, mariposa, contacto y fuentes
  useEffect(() => {
    listarVoces().then(({ voces: vs, porDefecto }) => {
      setVoces(vs || []);
      setVozId((a) => ((vs || []).some((v) => v.id === a) ? a : porDefecto || vs?.[0]?.id || ""));
    }).catch(() => {});
    (async () => {
      const [logo, mariposa, empresa] = await Promise.all([
        cargarImagen(`${BASE}logo-earth-park.png`).catch(() => null),
        cargarImagen(`${BASE}cotizacion/animal-5.png`).catch(() => null),
        cargarEmpresa().catch(() => null),
      ]);
      const c = completarEmpresa(empresa || {}).contacto;
      setBase({ logo, mariposa, contacto: [c.whatsapp && `WhatsApp ${c.whatsapp}`, c.instagram && `Instagram ${c.instagram}`, c.web].filter(Boolean) });
      await Promise.all(['76px "Bree Serif"', "600 46px Outfit", "40px Outfit"].map((f) => document.fonts?.load(f).catch(() => null)));
      setVersionImg((v) => v + 1);
    })();
  }, []);

  // Cargar las fotos que falten
  useEffect(() => {
    const medios = proyecto.escenas.flatMap((e) => (e.fotos || []).filter(Boolean).map(normalizarMedio));
    const refs = [...new Set(medios.filter((m) => m.tipo === "foto").map((m) => m.ref))].filter((r) => !imagenes.has(r));
    const vids = [...new Set(medios.filter((m) => m.tipo === "video").map((m) => m.ref))].filter((r) => !videos.has(r));
    if (!refs.length && !vids.length) return;
    refs.forEach((r) => imagenes.set(r, null));
    vids.forEach((r) => videos.set(r, null));
    Promise.all([
      ...refs.map(async (r) => { try { imagenes.set(r, await cargarImagen(urlFoto(r))); } catch { imagenes.delete(r); } }),
      ...vids.map(async (r) => { try { videos.set(r, await cargarVideo(r)); } catch (e) { videos.delete(r); setError(e.message); } }),
    ]).then(() => setVersionImg((v) => v + 1));
  }, [proyecto, imagenes, videos]);

  const vigentes = proyecto.escenas.map((e) => vozVigente(e, e.voz, vozId));
  const linea = useMemo(() => armarLinea(proyecto, vigentes), [proyecto, vozId]); // eslint-disable-line react-hooks/exhaustive-deps
  const dims = FORMATOS[formato];
  const rec = useMemo(() => ({ W: dims.ancho, H: dims.alto, imagenes, videos, logo: base.logo, mariposa: base.mariposa, contacto: base.contacto, cta: proyecto.cta, subtitulos,
    posTexto: proyecto.posTexto || "centro", posSubs: proyecto.posSubs || "abajo" }),
    [dims, imagenes, videos, base, proyecto.cta, subtitulos, proyecto.posTexto, proyecto.posSubs, versionImg]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dibujar la vista previa cuando no está sonando
  useEffect(() => {
    if (sonando) return;
    const c = canvasRef.current;
    if (!c) return;
    let vigente = true;
    const tt = Math.min(t, linea.total - 0.01);
    prepararVideos(linea, tt, videos).then(() => {
      if (!vigente) return;
      c.width = dims.ancho;
      c.height = dims.alto;
      dibujarFrameGuion(c.getContext("2d"), linea, tt, rec);
    });
    return () => { vigente = false; };
  }, [linea, rec, t, sonando, dims, videos]);

  const pausarVideos = useCallback(() => { videos.forEach((v) => v?.el && !v.el.paused && v.el.pause()); }, [videos]);

  const detener = useCallback(() => {
    const r = reproRef.current;
    if (r) { try { r.fuente.stop(); } catch { /* ya paró */ } cancelAnimationFrame(r.raf); }
    reproRef.current = null;
    pausarVideos();
    setSonando(false);
  }, [pausarVideos]);
  useEffect(() => detener, [detener]);

  const reproducir = async () => {
    if (sonando) { detener(); return; }
    setError("");
    try {
      const ac = contextoAudio();
      await ac.resume();
      const pista = await mezclar(linea, musica?.buffer, volumen, videos);
      const fuente = ac.createBufferSource();
      fuente.buffer = pista;
      fuente.connect(ac.destination);
      const desde = t >= linea.total - 0.1 ? 0 : t;
      const t0 = ac.currentTime + 0.05;
      fuente.start(t0, desde);
      const c = canvasRef.current;
      const ctx = c.getContext("2d");
      const paso = () => {
        const ahora = desde + Math.max(0, ac.currentTime - t0);
        if (ahora >= linea.total) { setT(linea.total); detener(); return; }
        // Los videos siguen la línea de tiempo: se corrigen si se desfasan
        const visibles = planosVisibles(linea, ahora);
        const activos = new Set(visibles.map((p) => p.video.ref));
        videos.forEach((v, ref) => { if (v?.el && !activos.has(ref) && !v.el.paused) v.el.pause(); });
        visibles.forEach((p) => {
          const v = videos.get(p.video.ref);
          if (!v?.el) return;
          const objetivo = tiempoEnClip(p, ahora);
          v.el.playbackRate = velocidadClip(p);
          // Con audio original se corrige antes, para que la boca y la voz vayan juntas
          if (Math.abs(v.el.currentTime - objetivo) > (p.video.audio ? 0.12 : 0.25)) v.el.currentTime = objetivo;
          if (v.el.paused && objetivo < (p.video.dur || v.dur) - 0.1) v.el.play().catch(() => {});
        });
        dibujarFrameGuion(ctx, linea, ahora, rec);
        setT(ahora);
        reproRef.current.raf = requestAnimationFrame(paso);
      };
      reproRef.current = { fuente, raf: 0 };
      setSonando(true);
      paso();
    } catch (e) { setError(e.message); }
  };

  // ── Edición ──
  const cambiarEscena = (i, parche) => setProyecto((p) => ({ ...p, escenas: p.escenas.map((e, j) => (j === i ? { ...e, ...parche } : e)) }));
  const quitarFoto = (i, k) => cambiarEscena(i, { fotos: proyecto.escenas[i].fotos.filter((_, z) => z !== k) });
  const agregarEscena = () => setProyecto((p) => {
    const ultima = p.escenas[p.escenas.length - 1];
    return { ...p, escenas: insertarEscena(p.escenas, ultima?.cierre ? p.escenas.length - 1 : p.escenas.length) };
  });
  const agregarEscenaEn = (pos) => setProyecto((p) => ({ ...p, escenas: insertarEscena(p.escenas, pos) }));
  const borrarEscena = (i) => setProyecto((p) => ({ ...p, escenas: p.escenas.filter((_, j) => j !== i) }));

  const generarVoces = async () => {
    if (!vozId) { setError("Elige una voz"); return; }
    setError("");
    setOcupado("voz");
    try {
      const escenas = [...proyecto.escenas];
      for (let i = 0; i < escenas.length; i++) {
        const texto = (escenas[i].locucion || "").trim();
        if (!texto || vozVigente(escenas[i], escenas[i].voz, vozId)) continue;
        setAviso(`Generando la voz de la escena ${i + 1} de ${escenas.length}…`);
        const v = await generarVoz(texto, vozId, { anterior: escenas[i - 1]?.locucion, siguiente: escenas[i + 1]?.locucion });
        escenas[i] = { ...escenas[i], voz: { texto, voiceId: vozId, audio: v.audio, palabras: v.palabras, dur: v.dur } };
        setProyecto((p) => ({ ...p, escenas: p.escenas.map((e, j) => (j === i ? escenas[i] : e)) }));
      }
      setAviso("Voces listas");
      await guardarProyecto({ ...proyecto, escenas }, true);
    } catch (e) { setError(`Voz: ${e.message}`); setAviso(""); }
    setOcupado("");
  };

  const guardarProyecto = async (p0 = proyecto, silencioso = false, id = filaId) => {
    const p = planId && !p0.plan_id ? { ...p0, plan_id: planId } : p0; // pieza del plan ligada a este video
    let guardadoId = id;
    if (id) await actualizar(id, p);
    else { const fila = await guardar(MODO, p.titulo, p); if (fila) { setFilaId(fila.id); guardadoId = fila.id; } }
    if (p.plan_id && guardadoId) await marcarEnProduccion(p.plan_id, guardadoId).catch((e) => setError(`El plan no se actualizó: ${e.message}`));
    if (!silencioso) { setAviso("Guardado"); setTimeout(() => setAviso(""), 2000); }
  };

  const abrir = (fila) => { detener(); setProyecto(structuredClone(fila.resultado)); setFilaId(fila.id); setPlanId(fila.resultado?.plan_id || null); setT(0); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const nuevoDesde = (plantilla, plan = planId) => { detener(); setProyecto(structuredClone(plantilla)); setFilaId(null); setPlanId(plan); setT(0); };

  // Las tomas nuevas solo entran al plan si la pieza no tenía: así no se pierden las ya planeadas ni las grabadas
  const tomasAlPlan = async (tomas) => {
    if (!planId || !tomas.length) return;
    try {
      const actual = await leerPieza(planId);
      if (actual?.propuesta?.tomas?.length) return;
      const propuesta = await guardarTomasEnPlan(planId, tomas);
      setPieza((p) => (p ? { ...p, propuesta } : p));
    } catch (e) { setError(`Las tomas no quedaron en el plan: ${e.message}`); }
  };

  // Mateo escribe el guion de la pieza aprobada (tema, gancho y tomas del plan)
  const escribirDelPlan = async () => {
    setOcupado("ia");
    setError("");
    try {
      const actual = (await leerPieza(planId)) || pieza;
      const data = await llamarClaudeStream(WORKER_URL, { model: MODEL, max_tokens: 8000, system: SISTEMA_AGENTE, messages: [{ role: "user", content: promptGuionDelPlan(actual) }] });
      const g = extraerObjetoJSON((data?.content || []).filter((b) => b.type === "text").map((b) => b.text).join(""));
      if (!g?.escenas?.length) throw new Error("Mateo no devolvió el guion. Intenta de nuevo.");
      const planeadas = actual.propuesta?.tomas || [];
      const tomas = planeadas.length ? planeadas : normalizarTomas(g.tomas);
      const p = {
        titulo: g.titulo || actual.tema, cta: g.cta || "Reserva tu cupo", musica_sugerida: g.musica_sugerida || "", caption: g.caption || "", hashtags: g.hashtags || [],
        escenas: respetarGancho(g.escenas, actual.propuesta?.gancho).map((e) => ({ ...e, fotos: [] })), tomas, plan_id: planId,
      };
      nuevoDesde(p);
      await guardarProyecto(p, true, null);
      await tomasAlPlan(tomas);
      setAviso("Guion listo con lo que ya estaba aprobado. Ahora elige las fotos o videos de cada escena.");
    } catch (e) { setError(e.message); }
    setOcupado("");
  };

  const ordenarConIA = async (texto) => {
    setOcupado("ia");
    setError("");
    try {
      const data = await llamarClaudeStream(WORKER_URL, { model: MODEL, max_tokens: 8000, messages: [{ role: "user", content: promptOrdenarGuion(texto) }] });
      const g = extraerObjetoJSON((data?.content || []).filter((b) => b.type === "text").map((b) => b.text).join(""));
      if (!g?.escenas?.length) throw new Error("No se pudo leer el guion. Revisa que tenga locución por escena.");
      const tomas = normalizarTomas(g.tomas);
      const p = { titulo: g.titulo || "Video", cta: g.cta || "Reserva tu cupo", musica_sugerida: g.musica_sugerida || "", escenas: g.escenas.map((e) => ({ ...e, fotos: [] })), tomas, ...(planId ? { plan_id: planId } : {}) };
      nuevoDesde(p);
      if (planId) { await guardarProyecto(p, true, null); await tomasAlPlan(tomas); }
      setPegando(false);
      setAviso("Guion listo. Ahora elige las fotos de cada escena.");
    } catch (e) { setError(e.message); }
    setOcupado("");
  };

  const exportar = async (clave) => {
    detener();
    setError("");
    setOcupado(`exp-${clave}`);
    setProgreso(0);
    try {
      const f = FORMATOS[clave];
      const pista = await mezclar(linea, musica?.buffer, volumen, videos);
      const recExp = { ...rec, W: f.ancho, H: f.alto };
      const r = await exportarVideo(linea, pista, setProgreso, { dibujar: (ctx, g, tt) => dibujarFrameGuion(ctx, g, tt, recExp), preparar: (tt) => prepararVideos(linea, tt, videos), ancho: f.ancho, alto: f.alto });
      if (clave === "vertical") { setExportado(r.blob); setEnvio(null); }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(r.blob);
      a.download = `${proyecto.titulo || "video"} - ${clave === "vertical" ? "9x16" : "16x9"}.${r.extension}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { setError(`Exportar: ${e.message}`); }
    setOcupado("");
  };

  const [portada, setPortada] = useState(null);
  const enviarLu = async () => {
    setEnvio({ cargando: true });
    try {
      await guardarProyecto(proyecto, true);
      await enviarALu(planId, { tipo: "reel", archivos: [exportado], caption: captionCompleto(proyecto.caption, proyecto.hashtags), tema: pieza?.tema || proyecto.titulo, portada });
      setPieza((p) => (p ? { ...p, estado: "lista" } : p));
      setEnvio({ ok: true });
    } catch (e) { setEnvio({ error: e.message }); }
  };

  // ── Videos ──
  const necesitaPara = (i, cantidad) => tiempoPorMedio(linea.escenas[i]?.duracion || 6, cantidad);
  const cargarVideoEscena = async (i, archivo) => {
    if (!archivo) return;
    setError("");
    setOcupado(`video-${i}`);
    try {
      const { ref, local } = await subirVideo(archivo);
      const v = await cargarVideo(ref);
      videos.set(ref, v);
      if (local) setAviso("Ese video pesa más de 50 MB: queda solo en este equipo. Si abres el proyecto en otro lado, vuelve a cargarlo.");
      setRecortando({ escena: i, k: null, medio: { tipo: "video", ref, inicio: 0, dur: v.dur, nombre: archivo.name } });
    } catch (e) { setError(`Video: ${e.message}`); }
    setOcupado("");
  };
  const usarVideoDrive = async (i, v) => {
    setEligiendoVideo(null);
    if (v.mb > 400 && !window.confirm(`Ese video pesa ${v.mb} MB y puede tardar en cargar. ¿Lo usamos igual?`)) return;
    setError("");
    setOcupado(`video-${i}`);
    setAviso("Trayendo el video de Drive…");
    try {
      const ref = `drive:${v.id}`;
      const cargado = videos.get(ref) || (await cargarVideo(ref));
      videos.set(ref, cargado);
      setAviso("");
      setRecortando({ escena: i, k: null, medio: { tipo: "video", ref, inicio: 0, dur: cargado.dur, nombre: v.nombre } });
    } catch (e) { setError(`Video: ${e.message}`); setAviso(""); }
    setOcupado("");
  };
  const guardarRecorte = (inicio, audio, volumenClip) => {
    const { escena, k, medio } = recortando;
    const nuevo = { ...medio, inicio, audio, volumen: volumenClip };
    const fotos = [...(proyecto.escenas[escena].fotos || [])];
    if (k == null) fotos.push(nuevo); else fotos[k] = nuevo;
    cambiarEscena(escena, { fotos });
    setRecortando(null);
    setT(linea.escenas[escena]?.inicio + 0.6 || 0);
  };

  const sinVoz = proyecto.escenas.filter((e, i) => e.locucion?.trim() && !vigentes[i]).length;
  const sinFoto = proyecto.escenas.filter((e) => !(e.fotos || []).length).length;

  return (
    <div className="max-w-6xl mx-auto pb-10">
      <div className="flex items-center gap-2 mb-1">
        <Link to="/marketing" className="btn-ghost !px-2"><ArrowLeft className="w-4 h-4" /></Link>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-white">Video con guion propio</h1>
      </div>
      <p className="text-sm text-gray-400 mb-4">Pega el guion, elige fotos reales para cada escena y descárgalo vertical y horizontal.</p>

      <div className="flex flex-wrap gap-2 mb-4">
        <button onClick={() => { setPieza(null); nuevoDesde(PROMO_HOLLYWOOD, null); }} className="btn-secondary !py-2 !px-3 text-sm">Ejemplo: Promo Hollywood Boyacense</button>
        <button onClick={() => setPegando(true)} className="btn-secondary !py-2 !px-3 text-sm flex items-center gap-1.5"><FileText className="w-4 h-4" /> Pegar otro guion</button>
        <button onClick={() => nuevoDesde(PROYECTO_VACIO)} className="btn-ghost text-sm">En blanco</button>
      </div>

      {ocupado === "plan" && <p className="text-sm text-amber-300 flex items-center gap-2 mb-4"><Loader2 className="w-4 h-4 animate-spin" /> Abriendo lo que ya se planeó…</p>}
      {planId && pieza?.id === planId && (
        <div className="glass-card p-4 mb-4 space-y-2">
          <p className="text-xs text-gray-400">Pieza del plan {pieza.codigo && <span className="font-mono font-semibold text-lime-300">{pieza.codigo}</span>}</p>
          <p className="text-sm font-semibold text-white">{pieza.tema}</p>
          {pieza.propuesta?.gancho && <p className="text-sm text-gray-300">Gancho aprobado: “{pieza.propuesta.gancho}”</p>}
          {estaVacio(proyecto) && ocupado !== "plan" && (
            <>
              <p className="text-xs text-gray-400">Esta pieza todavía no tiene guion. Mateo lo escribe con el tema, el gancho y las tomas que ya aprobaste, o pegas el tuyo.</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={escribirDelPlan} disabled={!!ocupado} className="btn-primary !py-2 !px-3 text-sm flex items-center gap-1.5 disabled:opacity-40">
                  {ocupado === "ia" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />} Escribir el guion de lo planeado
                </button>
                <button onClick={() => setPegando(true)} disabled={!!ocupado} className="btn-secondary !py-2 !px-3 text-sm flex items-center gap-1.5 disabled:opacity-40"><FileText className="w-4 h-4" /> Pegar mi guion</button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-[1fr_380px] gap-4 items-start">
        {/* Escenas */}
        <div className="space-y-3 order-2 lg:order-1 min-w-0">
          <div className="glass-card p-4">
            <label className="block"><span className="text-xs text-gray-400">Título</span>
              <input className={campo} value={proyecto.titulo || ""} onChange={(e) => setProyecto({ ...proyecto, titulo: e.target.value })} /></label>
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
              <label className="block"><span className="text-xs text-gray-400">Botón final</span>
                <input className={campo} value={proyecto.cta || ""} onChange={(e) => setProyecto({ ...proyecto, cta: e.target.value })} /></label>
              {proyecto.musica_sugerida && <p className="text-xs text-gray-400 self-end"><Music className="w-3.5 h-3.5 inline mr-1" />Música sugerida: {proyecto.musica_sugerida}</p>}
              {proyecto.tomas?.length > 0 && (
                <button onClick={abrirTomas} className="text-xs text-lime-300 border border-lime-500/40 rounded-lg px-2 py-1 self-end"
                  title={planId ? "Abrir la lista de tomas de esta pieza" : "Crea la pieza en el plan (con su código EP, por aprobar) y abre la lista de tomas"}>
                  🎬 Lista de tomas ({proyecto.tomas.length})
                </button>
              )}
            </div>
          </div>

          {proyecto.escenas.map((e, i) => {
            const lin = linea.escenas[i];
            const alargada = lin && lin.duracion > aSegundos(e.hasta) - aSegundos(e.desde) + 0.05;
            return (
              <Fragment key={i}>
              {i > 0 && (
                <div className="flex items-center gap-2 -my-1.5">
                  <span className="flex-1 border-t border-dashed border-emerald-900/70" />
                  <button onClick={() => agregarEscenaEn(i)} className="flex items-center gap-1 text-xs text-emerald-300 hover:text-lime-300 px-2.5 py-1 rounded-full border border-emerald-800/70 bg-black/20"
                    title={`Insertar una escena entre la ${i} y la ${i + 1}`}>
                    <Plus className="w-3.5 h-3.5" /> Insertar escena aquí
                  </button>
                  <span className="flex-1 border-t border-dashed border-emerald-900/70" />
                </div>
              )}
              <div className="glass-card p-4">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-sm font-bold text-lime-300">{e.cierre ? "Cierre" : `Escena ${i + 1}`}</span>
                  <input className={`${campo} !w-20 !py-1 text-center`} value={e.desde} onChange={(x) => cambiarEscena(i, { desde: x.target.value })} aria-label="Desde" />
                  <span className="text-gray-500">→</span>
                  <input className={`${campo} !w-20 !py-1 text-center`} value={e.hasta} onChange={(x) => cambiarEscena(i, { hasta: x.target.value })} aria-label="Hasta" />
                  {lin && <span className="text-xs text-gray-500">en el video: {aReloj(lin.inicio)}–{aReloj(lin.inicio + lin.duracion)}{alargada ? " (se alargó para que quepa la voz)" : ""}</span>}
                  <span className="flex-1" />
                  <label className="flex items-center gap-1 text-xs text-gray-400"><input type="checkbox" className="accent-lime-400" checked={!!e.cierre} onChange={(x) => cambiarEscena(i, { cierre: x.target.checked })} /> Cierre con logo</label>
                  <button onClick={() => borrarEscena(i)} className="p-1.5 text-gray-500 hover:text-red-400" aria-label="Borrar escena"><Trash2 className="w-4 h-4" /></button>
                </div>
                {e.toma && <p className="text-xs text-gray-400 mb-2 italic">Toma: {e.toma}</p>}
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="block"><span className="text-xs text-gray-400">Locución {vigentes[i] ? <span className="text-lime-400">· voz lista</span> : e.locucion?.trim() ? <span className="text-amber-300">· falta voz</span> : null}</span>
                    <textarea rows={3} className={campo} value={e.locucion || ""} onChange={(x) => cambiarEscena(i, { locucion: x.target.value })} /></label>
                  <label className="block">
                    <span className="text-xs text-gray-400 flex items-center justify-between gap-2">Texto en pantalla
                      {!e.cierre && (
                        <select value={e.posTexto || ""} onChange={(x) => cambiarEscena(i, { posTexto: x.target.value || undefined })}
                          className="!w-auto !py-0.5 !px-2 !text-xs !rounded-md !bg-black/30 !border-emerald-900/60 text-gray-300" aria-label="Posición del texto en esta escena">
                          <option value="">Posición: como todo el video</option>
                          {POSICIONES.map((p) => <option key={p} value={p}>Solo esta escena: {NOMBRE_POS[p]}</option>)}
                        </select>
                      )}
                    </span>
                    <textarea rows={3} className={campo} value={e.texto || ""} onChange={(x) => cambiarEscena(i, { texto: x.target.value })} /></label>
                  {e.cierre && (
                    <label className="block sm:col-span-2"><span className="text-xs text-gray-400">Texto del banner</span>
                      <input className={campo} value={textoBanner(e, rec)} placeholder={BANNER_INICIAL} onChange={(x) => cambiarEscena(i, { banner: x.target.value })} /></label>
                  )}
                </div>
                <div className="flex gap-2 mt-3 flex-wrap">
                  {(e.fotos || []).map((crudo, k) => {
                    const m = normalizarMedio(crudo);
                    const n = (e.fotos || []).length;
                    const necesita = necesitaPara(i, n);
                    const corto = m.tipo === "video" && !revisarTramo(m.dur, m.inicio, necesita).alcanza;
                    return (
                      <div key={`${m.ref}${k}`} className={`relative w-20 h-20 rounded-lg overflow-hidden border ${corto ? "border-amber-400" : "border-emerald-900/60"}`}>
                        {m.tipo === "video" ? (
                          <button onClick={() => setRecortando({ escena: i, k, medio: m })} className="w-full h-full block" title="Elegir el tramo">
                            <video src={urlVideo(m.ref) ? `${urlVideo(m.ref)}#t=${m.inicio}` : undefined} muted playsInline preload="metadata" className="w-full h-full object-cover bg-black" />
                            <span className="absolute bottom-0 inset-x-0 bg-negro/70 text-[10px] text-blanco flex items-center justify-center gap-1 py-0.5">
                              {m.audio ? <Volume2 className="w-2.5 h-2.5" aria-label="Con audio original" /> : <Scissors className="w-2.5 h-2.5" />} {aReloj(m.inicio)}–{aReloj(m.inicio + necesita)}
                            </span>
                          </button>
                        ) : (
                          <img src={urlFoto(m.ref)} alt="" className="w-full h-full object-cover" />
                        )}
                        <button onClick={() => quitarFoto(i, k)} className="absolute top-0.5 right-0.5 bg-black/70 rounded-full p-0.5" aria-label="Quitar"><X className="w-3.5 h-3.5 text-white" /></button>
                      </div>
                    );
                  })}
                  {(e.fotos || []).length < 3 && (
                    <>
                      <button onClick={() => setEligiendo(i)} className="w-20 h-20 rounded-lg border border-dashed border-emerald-700 text-emerald-300 flex flex-col items-center justify-center text-[11px] gap-1">
                        <ImagePlus className="w-5 h-5" /> Foto
                      </button>
                      <button onClick={() => setEligiendoVideo(i)} disabled={!!ocupado} className="w-20 h-20 rounded-lg border border-dashed border-sky-700 text-sky-300 flex flex-col items-center justify-center text-[11px] gap-1 disabled:opacity-60">
                        {ocupado === `video-${i}` ? <Loader2 className="w-5 h-5 animate-spin" /> : <Film className="w-5 h-5" />} {ocupado === `video-${i}` ? "Cargando" : "Video"}
                      </button>
                    </>
                  )}
                </div>
              </div>
              </Fragment>
            );
          })}
          <button onClick={agregarEscena} className="btn-secondary !py-2 text-sm flex items-center gap-2"><Plus className="w-4 h-4" /> Agregar escena</button>

          {guardados.length > 0 && (
            <div className="glass-card p-4">
              <p className="text-sm font-semibold text-white mb-2">Guardados</p>
              <div className="space-y-1">
                {guardados.map((g) => (
                  <div key={g.id} className="flex items-center gap-2 text-sm">
                    <button onClick={() => abrir(g)} className="flex-1 text-left text-gray-200 hover:text-lime-300 truncate">{g.tema || g.resultado?.titulo}</button>
                    <span className="text-xs text-gray-500">{new Date(g.creado_at).toLocaleDateString("es-CO")}</span>
                    <button onClick={() => borrar(g.id)} className="p-1 text-gray-500 hover:text-red-400" aria-label="Borrar"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Vista previa y controles */}
        <aside className="glass-card p-4 space-y-3 order-1 lg:order-2 lg:sticky lg:top-4">
          <div className="flex gap-2">
            {Object.entries(FORMATOS).map(([k, f]) => (
              <button key={k} onClick={() => setFormato(k)} className={`flex-1 text-sm py-1.5 rounded-lg border ${formato === k ? "border-lime-400 text-lime-300 bg-lime-400/10" : "border-white/10 text-gray-400"}`}>{f.nombre}</button>
            ))}
          </div>
          <div className="flex justify-center bg-black rounded-xl overflow-hidden">
            <canvas ref={canvasRef} className={formato === "vertical" ? "h-[58vh] max-h-[560px] w-auto" : "w-full h-auto"} style={{ aspectRatio: `${dims.ancho}/${dims.alto}` }} />
          </div>
          <div className="flex items-center gap-2">
            <button onClick={reproducir} className="p-2 rounded-full bg-lime-400 text-emerald-950" aria-label={sonando ? "Pausar" : "Reproducir"}>{sonando ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}</button>
            <input type="range" min={0} max={linea.total} step={0.05} value={Math.min(t, linea.total)} onChange={(e) => { detener(); setT(Number(e.target.value)); }} className="flex-1 accent-lime-400" />
            <span className="text-xs text-gray-400 w-20 text-right">{aReloj(t)} / {aReloj(linea.total)}</span>
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
            <label className="block"><span className="text-xs text-gray-400">Voz del narrador</span>
              <select className={campo} value={vozId} onChange={(e) => setVozId(e.target.value)}>
                {voces.map((v) => <option key={v.id} value={v.id}>{v.nombre || v.name}</option>)}
              </select></label>
            <button onClick={generarVoces} disabled={!!ocupado || !sinVoz} className="btn-secondary !py-2 !px-3 text-sm flex items-center gap-1.5 disabled:opacity-40">
              {ocupado === "voz" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />} {sinVoz ? `Voz (${sinVoz})` : "Voz lista"}
            </button>
          </div>

          <div>
            <span className="text-xs text-gray-400">Música de fondo (MP3 o M4A que tengas permiso de usar)</span>
            <div className="flex items-center gap-2 mt-1">
              <label className="btn-secondary !py-1.5 !px-3 text-xs cursor-pointer flex items-center gap-1.5 flex-shrink-0">
                <Music className="w-3.5 h-3.5" /> {musica ? "Cambiar" : "Cargar"}
                <input type="file" accept="audio/*" className="hidden" onChange={async (e) => {
                  const a = e.target.files?.[0];
                  if (!a) return;
                  try { setMusica({ buffer: await leerMusica(a), nombre: a.name }); } catch { setError("No se pudo leer ese audio"); }
                }} />
              </label>
              <span className="text-xs text-gray-300 truncate flex-1">{musica?.nombre || "Sin música"}</span>
              {musica && <button onClick={() => setMusica(null)} className="p-1 text-gray-500" aria-label="Quitar música"><X className="w-3.5 h-3.5" /></button>}
            </div>
            {musica && <input type="range" min={0} max={1} step={0.05} value={volumen} onChange={(e) => setVolumen(Number(e.target.value))} className="w-full accent-lime-400 mt-1" aria-label="Volumen de la música" />}
          </div>

          <div>
            <span className="text-xs text-gray-400">Texto en pantalla</span>
            <Segmentos opciones={POSICIONES} valor={proyecto.posTexto || "centro"} onCambiar={(v) => setProyecto({ ...proyecto, posTexto: v })} />
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input type="checkbox" className="accent-lime-400" checked={subtitulos} onChange={(e) => setSubtitulos(e.target.checked)} /> Subtítulos de la locución
            </label>
            {subtitulos && <Segmentos opciones={["arriba", "abajo"]} valor={proyecto.posSubs || "abajo"} onCambiar={(v) => setProyecto({ ...proyecto, posSubs: v })} />}
          </div>

          {(sinFoto > 0 || sinVoz > 0) && (
            <p className="text-xs text-amber-300">{[sinFoto && `${sinFoto} escena(s) sin foto`, sinVoz && `${sinVoz} sin voz`].filter(Boolean).join(" · ")}</p>
          )}
          {error && <p className="text-xs text-red-400">{error}</p>}
          {aviso && !error && <p className="text-xs text-lime-300">{aviso}</p>}

          <div className="grid grid-cols-2 gap-2">
            {Object.entries(FORMATOS).map(([k, f]) => (
              <button key={k} onClick={() => exportar(k)} disabled={!!ocupado} className="bg-lime-400 text-emerald-950 font-semibold text-sm rounded-xl py-2.5 flex items-center justify-center gap-1.5 disabled:opacity-40">
                {ocupado === `exp-${k}` ? `${Math.round(progreso * 100)} %` : <><Download className="w-4 h-4" /> {k === "vertical" ? "9:16" : "16:9"}</>}
              </button>
            ))}
          </div>
          {planId && ["aprobada", "en_produccion", "lista"].includes(pieza?.estado) && (
            <div className="space-y-2">
              <label className="block"><span className="text-xs text-gray-400">Texto para publicar</span>
                <textarea rows={3} className={campo} value={proyecto.caption || ""} onChange={(e) => setProyecto({ ...proyecto, caption: e.target.value })} /></label>
              {exportado && !envio?.ok && <ElegirPortada video={exportado} tituloInicial={proyecto.titulo || pieza?.tema || ""} onCambiar={setPortada} />}
              {envio?.ok ? <p className="text-xs text-lime-300">Lu ya lo tiene. Prográmalo en Marketing → Oficina IA, en "Plan aprobado".</p> : (
                <button onClick={enviarLu} disabled={!exportado || !!ocupado || envio?.cargando} className="btn-secondary w-full !py-2 text-sm flex items-center justify-center gap-1.5 disabled:opacity-40">
                  {envio?.cargando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {exportado ? "Enviar a Lu para publicar" : "Descarga el 9:16 para enviarlo a Lu"}
                </button>
              )}
              {envio?.error && <p className="text-xs text-red-400">{envio.error}</p>}
            </div>
          )}
          <button onClick={() => guardarProyecto()} className="btn-ghost w-full text-sm flex items-center justify-center gap-1.5"><Save className="w-4 h-4" /> Guardar proyecto</button>
          <p className="text-[11px] text-gray-500">La música no se guarda con el proyecto: vuelve a cargarla antes de descargar.</p>
        </aside>
      </div>

      {eligiendo !== null && (
        <ElegirFoto titulo={`Foto para la escena ${eligiendo + 1}`}
          onElegir={(ref) => { cambiarEscena(eligiendo, { fotos: [...(proyecto.escenas[eligiendo].fotos || []), ref] }); setEligiendo(null); }}
          onCerrar={() => setEligiendo(null)} />
      )}
      {eligiendoVideo !== null && (
        <ElegirVideo escena={eligiendoVideo} onDrive={(v) => usarVideoDrive(eligiendoVideo, v)}
          onArchivo={(a) => { const i = eligiendoVideo; setEligiendoVideo(null); cargarVideoEscena(i, a); }}
          onCerrar={() => setEligiendoVideo(null)} />
      )}
      {recortando && (
        <RecortarVideo medio={recortando.medio} video={videos.get(recortando.medio.ref)}
          necesita={necesitaPara(recortando.escena, (proyecto.escenas[recortando.escena].fotos || []).length + (recortando.k == null ? 1 : 0))}
          escena={recortando.escena} onGuardar={guardarRecorte} onCerrar={() => setRecortando(null)} />
      )}
      {pegando && <PegarGuion ocupado={ocupado === "ia"} onListo={ordenarConIA} onCerrar={() => setPegando(false)} />}
    </div>
  );
}

function PegarGuion({ ocupado, onListo, onCerrar }) {
  const [texto, setTexto] = useState("");
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/75 flex items-stretch sm:items-center justify-center sm:p-6" onClick={onCerrar}>
      <div className="w-full sm:max-w-2xl h-[100dvh] sm:h-auto flex flex-col sm:rounded-2xl p-4 gap-3 safe-area-top safe-area-bottom"
        style={{ background: "rgb(var(--hoja))", border: "1px solid rgb(var(--verde-borde) / 0.35)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-start">
          <div>
            <p className="text-base font-bold text-white">Pegar un guion</p>
            <p className="text-xs text-gray-400">Como venga: tabla, Word o texto. La IA solo lo ordena en escenas, no cambia lo que dice.</p>
          </div>
          <button onClick={onCerrar} className="text-gray-300 p-2 -m-2" aria-label="Cerrar"><X className="w-6 h-6" /></button>
        </div>
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={14} className={`${campo} flex-1 sm:flex-none`} placeholder="00:00 - 00:06 · Toma… · Locución… · Texto en pantalla…" />
        <button onClick={() => onListo(texto)} disabled={!texto.trim() || ocupado} className="btn-primary flex items-center justify-center gap-2 disabled:opacity-40">
          {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />} Ordenar en escenas
        </button>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Elegir el tramo del video. La duración la pone la escena: aquí solo se escoge desde qué segundo arranca.
 */
function RecortarVideo({ medio, video, necesita, escena, onGuardar, onCerrar }) {
  const [inicio, setInicio] = useState(medio.inicio || 0);
  const [audio, setAudio] = useState(!!medio.audio);
  const [vol, setVol] = useState(medio.volumen ?? 1);
  const [leyendo, setLeyendo] = useState(false);
  const [errorAudio, setErrorAudio] = useState("");
  const ref = useRef(null);
  const dur = medio.dur || video?.dur || 0;
  const maximo = Math.max(0, dur - necesita);
  const { alcanza, falta } = revisarTramo(dur, Math.min(inicio, maximo), necesita);
  const src = video?.el?.src || urlVideo(medio.ref);
  const pct = (x) => `${dur ? (x / dur) * 100 : 0}%`;

  useEffect(() => { if (ref.current && Math.abs(ref.current.currentTime - inicio) > 0.05 && ref.current.paused) ref.current.currentTime = inicio; }, [inicio]);

  useEffect(() => { if (ref.current) ref.current.volume = vol; }, [vol]);

  // Al marcar la casilla se comprueba de una vez que el video sí trae audio
  const cambiarAudio = async (activar) => {
    setErrorAudio("");
    if (!activar) { setAudio(false); return; }
    setLeyendo(true);
    try {
      if (!video?.el) throw new Error("sin cargar");
      await audioDeVideo(video);
      setAudio(true);
    } catch {
      setErrorAudio(video?.el ? "Este video no trae audio, o este navegador no lo puede leer." : "El video todavía está cargando. Intenta en un momento.");
    }
    setLeyendo(false);
  };

  const verTramo = () => {
    const el = ref.current;
    if (!el) return;
    el.currentTime = inicio;
    el.play().catch(() => {});
    const parar = () => { if (el.currentTime >= inicio + necesita - 0.05 || el.ended) { el.pause(); el.removeEventListener("timeupdate", parar); } };
    el.addEventListener("timeupdate", parar);
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/80 flex items-stretch sm:items-center justify-center sm:p-6" onClick={onCerrar}>
      <div className="w-full sm:max-w-xl h-[100dvh] sm:h-auto overflow-y-auto flex flex-col sm:rounded-2xl p-4 gap-3 safe-area-top safe-area-bottom"
        style={{ background: "rgb(var(--hoja))", border: "1px solid rgb(var(--verde-borde) / 0.35)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-start gap-3">
          <div>
            <p className="text-base font-bold text-white">Tramo del video · escena {escena + 1}</p>
            <p className="text-xs text-gray-400">Esta parte del video dura <b className="text-lime-300">{necesita.toFixed(1)} s</b>. Mueve la barra para elegir desde dónde arranca.</p>
          </div>
          <button onClick={onCerrar} className="text-gray-300 p-2 -m-2" aria-label="Cerrar"><X className="w-6 h-6" /></button>
        </div>
        <video ref={ref} src={src} muted={!audio} playsInline className="w-full max-h-[50vh] rounded-xl bg-black object-contain" />
        <div className="relative h-8 rounded-lg bg-white/10 overflow-hidden">
          <div className="absolute inset-y-0 bg-lime-400/40 border-x-2 border-lime-400" style={{ left: pct(Math.min(inicio, maximo)), width: pct(Math.min(necesita, dur)) }} />
          <span className="absolute left-2 top-1.5 text-[11px] text-gray-300">0:00</span>
          <span className="absolute right-2 top-1.5 text-[11px] text-gray-300">{aReloj(dur)}</span>
        </div>
        <input type="range" min={0} max={maximo} step={0.1} value={Math.min(inicio, maximo)} onChange={(e) => setInicio(Number(e.target.value))} className="w-full accent-lime-400" disabled={maximo <= 0} />
        <p className="text-sm text-gray-200 text-center">Usa del <b>{aReloj(Math.min(inicio, maximo))}</b> al <b>{aReloj(Math.min(inicio, maximo) + Math.min(necesita, dur))}</b> del video</p>
        {!alcanza && (
          <p className="text-xs text-amber-300">El video dura {dur.toFixed(1)} s y la escena necesita {necesita.toFixed(1)} s (faltan {falta.toFixed(1)} s). {audio ? "El final se queda quieto y sin sonido." : "Se pondrá un poco más lento y el final se queda quieto."} Si prefieres, acorta la escena o agrega otra foto o video.</p>
        )}
        <div className="rounded-lg border border-emerald-900/60 p-3 space-y-2">
          <label className="flex items-center gap-2 text-sm text-gray-200">
            <input type="checkbox" className="accent-lime-400" checked={audio} disabled={leyendo} onChange={(e) => cambiarAudio(e.target.checked)} />
            Usar el audio original del video {leyendo && <Loader2 className="w-4 h-4 animate-spin" />}
          </label>
          {audio && (
            <>
              <label className="flex items-center gap-2 text-xs text-gray-400">Volumen
                <input type="range" min={0.1} max={1} step={0.05} value={vol} onChange={(e) => setVol(Number(e.target.value))} className="flex-1 accent-lime-400" />
                <span className="w-10 text-right">{Math.round(vol * 100)} %</span>
              </label>
              <p className="text-[11px] text-gray-400">Suena solo este tramo: si la frase queda cortada, alarga el tiempo de la escena. La música baja sola, y si la escena tiene locución, este audio baja mientras habla el narrador.</p>
            </>
          )}
          {errorAudio && <p className="text-xs text-amber-300">{errorAudio}</p>}
        </div>
        <p className="text-[11px] text-gray-500">Si después generas la voz y la escena se alarga, el tramo se alarga solo desde el mismo punto de inicio.</p>
        <div className="flex gap-2">
          <button onClick={verTramo} className="btn-secondary flex-1 !py-2 text-sm flex items-center justify-center gap-1.5"><Play className="w-4 h-4" /> Ver tramo</button>
          <button onClick={() => onGuardar(Math.min(inicio, maximo), audio, vol)} disabled={leyendo} className="btn-primary flex-1 !py-2 text-sm">Usar este tramo</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Carpeta CONTENIDO de Drive (donde se suben los videos desde "Editar mis videos")
const CONTENIDO_DRIVE = { id: "1XsRgtxFgGMfsA4FjyVk-gQs8CyipQGJh", nombre: "CONTENIDO (videos)" };

function ElegirVideo({ escena, onDrive, onArchivo, onCerrar }) {
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/75 flex items-stretch sm:items-center justify-center sm:p-6" onClick={onCerrar}>
      <div className="w-full sm:max-w-3xl h-[100dvh] sm:h-[85vh] flex flex-col sm:rounded-2xl p-4 gap-3 safe-area-top safe-area-bottom"
        style={{ background: "rgb(var(--hoja))", border: "1px solid rgb(var(--verde-borde) / 0.35)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-bold text-white">Video para la escena {escena + 1}</p>
            <p className="text-xs text-gray-400">Elige uno de Drive o súbelo desde este equipo. Después escoges el tramo.</p>
          </div>
          <button onClick={onCerrar} className="text-gray-300 p-2 -m-2" aria-label="Cerrar"><X className="w-6 h-6" /></button>
        </div>
        <label className="btn-secondary !py-2 !px-3 text-sm flex items-center gap-2 cursor-pointer self-start">
          <Film className="w-4 h-4" /> Subir desde este equipo
          <input type="file" accept="video/*" className="hidden" onChange={(e) => onArchivo(e.target.files?.[0])} />
        </label>
        <p className="text-xs text-gray-400">O desde Drive:</p>
        <div className="flex-1 min-h-0">
          <ExploradorDrive tipo="video" categoriaSugerida="CONTENIDO" categoriasExtra={[CONTENIDO_DRIVE]} onTocar={onDrive} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

const NOMBRE_POS = { arriba: "Arriba", centro: "Centro", abajo: "Abajo" };

function Segmentos({ opciones, valor, onCambiar }) {
  return (
    <div className="flex gap-1 mt-1">
      {opciones.map((o) => (
        <button key={o} onClick={() => onCambiar(o)}
          className={`flex-1 text-xs py-1.5 rounded-lg border ${valor === o ? "border-lime-400 text-lime-300 bg-lime-400/10" : "border-white/10 text-gray-400"}`}>{NOMBRE_POS[o]}</button>
      ))}
    </div>
  );
}

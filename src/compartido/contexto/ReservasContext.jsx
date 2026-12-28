// Reservas y egresos: la fuente de verdad es Supabase (tablas reservas_dash y egresos_dash), así que se ven
// iguales desde cualquier equipo. El navegador solo guarda una copia de respaldo por si no hay internet.
import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";

const CACHE = "earthpark_v1";           // copia de respaldo (y origen de la migración única)
const MIGRADO = "ep_migrado_nube_v1";   // este equipo ya subió a la nube lo que tenía guardado
const initialState = { reservas: [], egresos: [] };

export function reducer(state, action) {
  switch (action.type) {
    case "ADD_RESERVA":
      return { ...state, reservas: [...state.reservas, action.payload] };
    case "UPDATE_RESERVA":
      return { ...state, reservas: state.reservas.map((r) => (r.reserva_id === action.payload.reserva_id ? action.payload : r)) };
    case "DELETE_RESERVA":
      return {
        ...state,
        reservas: state.reservas.filter((r) => r.reserva_id !== action.reserva_id),
        egresos: state.egresos.filter((e) => e.reserva_id !== action.reserva_id),
      };
    case "ADD_EGRESO":
      return { ...state, egresos: [...state.egresos, action.payload] };
    case "DELETE_EGRESO":
      return { ...state, egresos: state.egresos.filter((e) => e.egreso_id !== action.egreso_id) };
    case "UPDATE_EGRESO":
      return { ...state, egresos: state.egresos.map((e) => (e.egreso_id === action.payload.egreso_id ? action.payload : e)) };
    case "LOAD_EGRESOS_HISTORICOS": {
      const existentes = new Set(state.egresos.map((e) => e.egreso_id));
      return { ...state, egresos: [...state.egresos, ...action.payload.filter((e) => !existentes.has(e.egreso_id))] };
    }
    case "LOAD_STATE":
      return action.payload;
    default:
      return state;
  }
}

const colaVacia = () => ({ reservas: new Map(), egresos: new Map(), delReservas: new Set(), delEgresos: new Set() });
const hayCola = (c) => c.reservas.size || c.egresos.size || c.delReservas.size || c.delEgresos.size;
const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const mensajeError = (e) =>
  /relation .* does not exist|Could not find the table/i.test(e?.message || "")
    ? "Faltan las tablas de la nube. Corre base-de-datos/12_reservas_y_parametros.sql en Supabase → SQL Editor."
    : e?.message || "No se pudo conectar con Supabase";

const revisar = ({ error }) => { if (error) throw new Error(error.message); };
const trozos = (lista, n = 500) => Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, (i + 1) * n));

async function leerTabla(tabla) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from(tabla).select("datos").range(desde, desde + 999);
    if (error) throw new Error(error.message);
    filas.push(...data.map((f) => f.datos));
    if (data.length < 1000) break;
  }
  return filas;
}

function leerCopia() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) || "null");
    return c && Array.isArray(c.reservas) ? { reservas: c.reservas, egresos: c.egresos || [] } : null;
  } catch { return null; }
}

const ReservasContext = createContext(null);

export function ReservasProvider({ children }) {
  const [state, rawDispatch] = useReducer(reducer, initialState);
  const [nube, setNube] = useState({ cargando: true, error: "", guardando: false });
  const stateRef = useRef(state);
  stateRef.current = state;
  const cola = useRef(colaVacia());
  const timer = useRef(null);
  const intentos = useRef(0);
  const migrando = useRef(false);
  const ultimaCarga = useRef(0);

  const vaciar = useCallback(async () => {
    clearTimeout(timer.current);
    const lote = cola.current;
    if (!hayCola(lote)) { setNube((n) => (n.guardando ? { ...n, guardando: false } : n)); return; }
    cola.current = colaVacia();
    try {
      if (!supabase) throw new Error("Supabase no está configurado");
      const ahora = new Date().toISOString();
      for (const t of trozos([...lote.reservas.values()])) revisar(await supabase.from("reservas_dash").upsert(t.map((r) => ({ reserva_id: r.reserva_id, datos: r, actualizado_at: ahora }))));
      for (const t of trozos([...lote.egresos.values()])) revisar(await supabase.from("egresos_dash").upsert(t.map((e) => ({ egreso_id: e.egreso_id, reserva_id: e.reserva_id || null, datos: e, actualizado_at: ahora }))));
      for (const t of trozos([...lote.delEgresos])) revisar(await supabase.from("egresos_dash").delete().in("egreso_id", t));
      for (const t of trozos([...lote.delReservas])) revisar(await supabase.from("reservas_dash").delete().in("reserva_id", t));
      intentos.current = 0;
      if (migrando.current) { localStorage.setItem(MIGRADO, "1"); migrando.current = false; }
      setNube((n) => ({ ...n, error: "", guardando: hayCola(cola.current) }));
    } catch (e) {
      // Lo que no se pudo guardar vuelve a la cola (sin pisar cambios más nuevos) y se reintenta
      const c = cola.current;
      lote.reservas.forEach((v, k) => { if (!c.reservas.has(k) && !c.delReservas.has(k)) c.reservas.set(k, v); });
      lote.egresos.forEach((v, k) => { if (!c.egresos.has(k) && !c.delEgresos.has(k)) c.egresos.set(k, v); });
      lote.delReservas.forEach((k) => { if (!c.reservas.has(k)) c.delReservas.add(k); });
      lote.delEgresos.forEach((k) => { if (!c.egresos.has(k)) c.delEgresos.add(k); });
      setNube((n) => ({ ...n, error: `No se pudo guardar en la nube: ${mensajeError(e)}`, guardando: true }));
      if (++intentos.current <= 6) timer.current = setTimeout(vaciar, 10000);
    }
  }, []);

  const programar = useCallback(() => {
    setNube((n) => (n.guardando ? n : { ...n, guardando: true }));
    clearTimeout(timer.current);
    timer.current = setTimeout(vaciar, 400);
  }, [vaciar]);

  // Cada cambio se guarda en la nube (en lotes), salvo que no cambie nada
  const dispatch = useCallback((action) => {
    const antes = stateRef.current;
    const c = cola.current;
    switch (action.type) {
      case "ADD_RESERVA":
      case "UPDATE_RESERVA": {
        const r = action.payload;
        const previa = antes.reservas.find((x) => x.reserva_id === r.reserva_id);
        if (action.type === "UPDATE_RESERVA" && !previa) break;
        if (previa && iguales(previa, r) && !c.delReservas.has(r.reserva_id)) break;
        c.reservas.set(r.reserva_id, r); c.delReservas.delete(r.reserva_id); programar();
        break;
      }
      case "DELETE_RESERVA":
        c.reservas.delete(action.reserva_id); c.delReservas.add(action.reserva_id);
        antes.egresos.filter((e) => e.reserva_id === action.reserva_id).forEach((e) => { c.egresos.delete(e.egreso_id); c.delEgresos.add(e.egreso_id); });
        programar();
        break;
      case "ADD_EGRESO":
      case "UPDATE_EGRESO": {
        const e = action.payload;
        const previo = antes.egresos.find((x) => x.egreso_id === e.egreso_id);
        if (action.type === "UPDATE_EGRESO" && !previo) break;
        if (previo && iguales(previo, e) && !c.delEgresos.has(e.egreso_id)) break;
        c.egresos.set(e.egreso_id, e); c.delEgresos.delete(e.egreso_id); programar();
        break;
      }
      case "DELETE_EGRESO":
        c.egresos.delete(action.egreso_id); c.delEgresos.add(action.egreso_id); programar();
        break;
      case "LOAD_EGRESOS_HISTORICOS": {
        const existentes = new Set(antes.egresos.map((x) => x.egreso_id));
        const nuevos = action.payload.filter((e) => !existentes.has(e.egreso_id));
        nuevos.forEach((e) => c.egresos.set(e.egreso_id, e));
        if (nuevos.length) programar();
        break;
      }
      default:
        break;
    }
    rawDispatch(action);
  }, [programar]);

  const cargarNube = useCallback(async (inicial) => {
    try {
      if (!supabase) throw new Error("Supabase no está configurado");
      const [reservas, egresos] = await Promise.all([leerTabla("reservas_dash"), leerTabla("egresos_dash")]);
      let estado = { reservas, egresos };

      // Migración única por equipo: lo que este navegador tenía guardado y la nube todavía no
      const copia = inicial ? leerCopia() : null;
      if (copia && !localStorage.getItem(MIGRADO)) {
        const ids = new Set(reservas.map((r) => r.reserva_id));
        const eids = new Set(egresos.map((e) => e.egreso_id));
        const nr = copia.reservas.filter((r) => !ids.has(r.reserva_id));
        const ne = copia.egresos.filter((e) => !eids.has(e.egreso_id));
        if (nr.length || ne.length) {
          nr.forEach((r) => cola.current.reservas.set(r.reserva_id, r));
          ne.forEach((e) => cola.current.egresos.set(e.egreso_id, e));
          estado = { reservas: [...reservas, ...nr], egresos: [...egresos, ...ne] };
          migrando.current = true;
          programar();
        } else {
          localStorage.setItem(MIGRADO, "1");
        }
      }
      ultimaCarga.current = Date.now();
      rawDispatch({ type: "LOAD_STATE", payload: estado });
      setNube((n) => ({ ...n, cargando: false, error: "" }));
    } catch (e) {
      if (!inicial) return; // al refrescar, un fallo no debe tumbar lo que ya se ve
      const copia = leerCopia();
      if (copia) rawDispatch({ type: "LOAD_STATE", payload: copia });
      setNube((n) => ({ ...n, cargando: false, error: `Sin conexión con la nube: ${mensajeError(e)} Se muestra la copia de este equipo.` }));
    }
  }, [programar]);

  useEffect(() => { cargarNube(true); }, [cargarNube]);

  // Si trabajas desde dos equipos: al volver a la pestaña se traen los cambios del otro
  useEffect(() => {
    const volver = () => {
      if (document.visibilityState !== "visible") return;
      if (hayCola(cola.current) || Date.now() - ultimaCarga.current < 60000) return;
      cargarNube(false);
    };
    document.addEventListener("visibilitychange", volver);
    return () => document.removeEventListener("visibilitychange", volver);
  }, [cargarNube]);

  // Copia de respaldo en este equipo (solo se lee si no hay internet)
  useEffect(() => {
    if (nube.cargando) return;
    try { localStorage.setItem(CACHE, JSON.stringify(state)); } catch { /* sin espacio: no pasa nada */ }
  }, [state, nube.cargando]);

  if (nube.cargando) {
    return <div className="min-h-screen flex items-center justify-center" style={{ background: "rgb(var(--fondo))" }}><span className="text-green-400 text-lg">Cargando reservas…</span></div>;
  }
  return <ReservasContext.Provider value={{ state, dispatch, nube }}>{children}</ReservasContext.Provider>;
}

export const useReservas = () => useContext(ReservasContext);

// Carga de Supabase los precios y costos (tabla "parametros") antes de mostrar el dashboard.
// Si no hay conexión usa la última copia guardada en este equipo, y si tampoco la hay, los valores por defecto del código.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { aplicarParametros } from "../../configuracion/parametros";

const CACHE = "ep_parametros_cache";
const PreciosContext = createContext(null);

const mensaje = (e) =>
  /relation .* does not exist|Could not find the table/i.test(e?.message || "")
    ? "Faltan las tablas de la nube. Corre base-de-datos/12_reservas_y_parametros.sql en Supabase → SQL Editor."
    : e?.message || "No se pudo leer Supabase";

export function PreciosProvider({ children }) {
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");
  const [filas, setFilas] = useState([]);
  const [version, setVersion] = useState(0);

  const poner = useCallback((f) => {
    aplicarParametros(f);
    setFilas(f);
    setVersion((v) => v + 1);
  }, []);

  const cargar = useCallback(async () => {
    try {
      if (!supabase) throw new Error("Supabase no está configurado");
      const { data, error: e } = await supabase.from("parametros").select("*");
      if (e) throw new Error(e.message);
      try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch { /* la copia es solo un respaldo */ }
      setError("");
      poner(data);
    } catch (e) {
      setError(mensaje(e));
      let copia = [];
      try { copia = JSON.parse(localStorage.getItem(CACHE) || "[]"); } catch { /* sin copia */ }
      poner(copia);
    } finally {
      setListo(true);
    }
  }, [poner]);

  useEffect(() => { cargar(); }, [cargar]);

  const guardar = useCallback(async (clave, valor, quien) => {
    const { error: e } = await supabase.from("parametros").upsert({ clave, valor, actualizado_at: new Date().toISOString(), actualizado_por: quien || null });
    if (e) throw new Error(mensaje(e));
    await cargar();
  }, [cargar]);

  const restablecer = useCallback(async (clave) => {
    const { error: e } = await supabase.from("parametros").delete().eq("clave", clave);
    if (e) throw new Error(mensaje(e));
    await cargar();
  }, [cargar]);

  if (!listo) {
    return <div className="min-h-screen flex items-center justify-center" style={{ background: "rgb(var(--fondo))" }}><span className="text-green-400 text-lg">Cargando precios…</span></div>;
  }
  return <PreciosContext.Provider value={{ filas, error, version, guardar, restablecer, recargar: cargar }}>{children}</PreciosContext.Provider>;
}

export const usePrecios = () => useContext(PreciosContext);

// Elegir la portada del Reel antes de enviarlo a Lu: un cuadro del video o una foto, con título.
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { cuadrosDelVideo, cuadroDeFoto, dibujarPortada, aJpegPortada } from "./portada";

/** video: Blob o File · tituloInicial: texto sugerido · onCambiar(blob | null): portada lista en JPEG */
export default function ElegirPortada({ video, tituloInicial = "", onCambiar }) {
  const [cuadros, setCuadros] = useState([]);
  const [foto, setFoto] = useState(null);
  const [elegido, setElegido] = useState(0); // índice del cuadro, o "foto"
  const [titulo, setTitulo] = useState(tituloInicial);
  const [lugar, setLugar] = useState("abajo");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const lienzo = useRef(null);
  const avisar = useRef(onCambiar);
  avisar.current = onCambiar;

  useEffect(() => {
    let vivo = true;
    setCargando(true); setError(""); setCuadros([]); setFoto(null);
    avisar.current(null);
    cuadrosDelVideo(video).then((r) => {
      if (!vivo) return;
      setCuadros(r.cuadros.map((c) => ({ ...c, mini: miniatura(c.lienzo) })));
      setElegido(r.mejor);
    }).catch((e) => vivo && setError(`${e.message}. Puedes subir una foto como portada.`))
      .finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
  }, [video]);

  const cuadro = elegido === "foto" ? foto : cuadros[elegido];
  useEffect(() => {
    if (!cuadro) return undefined;
    let vivo = true;
    const espera = setTimeout(async () => {
      try {
        // Se arma aparte y se copia al final, para que dos cambios seguidos no se mezclen
        const c = await dibujarPortada(document.createElement("canvas"), cuadro, { titulo, lugar });
        const blob = await aJpegPortada(c);
        if (!vivo) return;
        const v = lienzo.current;
        if (v) { v.width = 360; v.height = 640; v.getContext("2d").drawImage(c, 0, 0, 360, 640); }
        avisar.current(blob);
      } catch (e) { if (vivo) setError(e.message); }
    }, 150);
    return () => { vivo = false; clearTimeout(espera); };
  }, [cuadro, titulo, lugar]);

  const subirFoto = async (archivo) => {
    if (!archivo) return;
    setError("");
    try { setFoto(await cuadroDeFoto(archivo)); setElegido("foto"); } catch (e) { setError(e.message); }
  };

  return (
    <div className="w-full rounded-xl border border-emerald-900/50 bg-black/20 p-3 space-y-2 text-left">
      <p className="text-xs font-semibold text-white">Portada en Instagram</p>
      {cargando && <p className="flex items-center gap-2 text-xs text-gray-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Buscando las mejores imágenes del video…</p>}
      <div className="flex gap-3">
        <div className="relative w-28 flex-shrink-0 self-start aspect-[9/16] rounded-lg overflow-hidden bg-black/40">
          {cuadro && <canvas ref={lienzo} className="w-full h-full" aria-label="Vista previa de la portada" />}
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="grid grid-cols-4 gap-1.5">
            {cuadros.map((c, i) => (
              <button key={i} type="button" onClick={() => setElegido(i)} aria-pressed={elegido === i} aria-label={`Imagen del segundo ${c.t.toFixed(0)}`}
                className={`aspect-[9/16] rounded-md overflow-hidden border-2 ${elegido === i ? "border-lime-400" : "border-transparent"}`}>
                <img src={c.mini} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
          <label className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs cursor-pointer ${elegido === "foto" ? "border-lime-400 text-lime-300" : "border-white/15 text-gray-300"}`}>
            <ImagePlus className="w-3.5 h-3.5" /> {foto ? "Cambiar foto" : "Usar una foto"}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { subirFoto(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        </div>
      </div>
      <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={60} placeholder="Título de la portada (vacío = sin texto)" aria-label="Título de la portada"
        className="w-full bg-black/30 border border-emerald-900/60 rounded-lg px-2.5 py-2 text-base sm:text-sm text-white" />
      <div className="flex items-center gap-2 text-xs text-gray-400">
        Título
        {["arriba", "abajo"].map((l) => (
          <button key={l} type="button" onClick={() => setLugar(l)} aria-pressed={lugar === l}
            className={`px-2.5 py-1 rounded-lg border ${lugar === l ? "border-lime-400 text-lime-300" : "border-white/15"}`}>{l}</button>
        ))}
      </div>
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}

function miniatura(lienzo) {
  const c = document.createElement("canvas");
  c.width = 135; c.height = Math.round((135 * lienzo.height) / lienzo.width);
  c.getContext("2d").drawImage(lienzo, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75);
}

// Al tocar "Producir" en un video del plan: con qué herramienta hacerlo. Todas parten de lo ya aprobado.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Clapperboard, Film, Video, X } from "lucide-react";
import { modoDePieza } from "../guion/piezaPlan";

export const HERRAMIENTAS_VIDEO = [
  { modo: "guion_propio", ruta: "/marketing/guion", icono: Video, titulo: "Video con guion", texto: "Tus fotos y videos reales, con voz y texto en pantalla." },
  { modo: "cine", ruta: "/marketing/cine", icono: Clapperboard, titulo: "Videos cinematográficos", texto: "Imágenes hechas con IA. Animarlas es opcional y viene apagado." },
  { modo: "video", ruta: "/marketing/animado", icono: Film, titulo: "Videos animados", texto: "Dibujos animados que explican una idea, sin fotos." },
];

export default function ElegirHerramienta({ pieza, onElegir, onCerrar }) {
  const [actual, setActual] = useState(null);
  useEffect(() => {
    let vivo = true;
    modoDePieza(pieza).then((m) => vivo && setActual(m)).catch(() => {});
    return () => { vivo = false; };
  }, [pieza]);

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/75 flex items-stretch sm:items-center justify-center sm:p-6" onClick={onCerrar}>
      <div role="dialog" aria-label="Elegir herramienta" className="w-full sm:max-w-md h-[100dvh] sm:h-auto overflow-y-auto sm:rounded-2xl p-4 space-y-3 safe-area-top safe-area-bottom"
        style={{ background: "rgb(var(--hoja))", border: "1px solid rgb(var(--verde-borde) / 0.35)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold text-white">¿Con qué lo quieres producir?</p>
            <p className="text-sm text-gray-300">{pieza.codigo ? `${pieza.codigo} · ` : ""}{pieza.tema}</p>
          </div>
          <button onClick={onCerrar} className="text-gray-300 p-2 -m-2" aria-label="Cerrar"><X className="w-6 h-6" /></button>
        </div>
        {HERRAMIENTAS_VIDEO.map(({ modo, ruta, icono: Icono, titulo, texto }) => (
          <button key={modo} onClick={() => onElegir(ruta)} className={`w-full text-left flex items-center gap-3 rounded-xl p-3 border ${actual === modo ? "border-lime-400" : "border-emerald-900/60"} hover:border-lime-400`}>
            <Icono className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-white">{titulo}</span>
              <span className="block text-xs text-gray-400">{texto}</span>
              {actual === modo && <span className="block text-xs font-semibold text-lime-300">Ya lo empezaste aquí</span>}
            </span>
          </button>
        ))}
        <p className="text-xs text-gray-400 pb-4">Cualquiera parte del tema y el gancho que ya aprobaste. Si ya tiene guion, se conservan las mismas palabras.</p>
      </div>
    </div>,
    document.body,
  );
}

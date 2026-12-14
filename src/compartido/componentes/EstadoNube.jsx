// Aviso visible cuando algo no se está guardando en la nube (o mientras se guarda).
import { useReservas } from "../contexto/ReservasContext";
import { usePrecios } from "../contexto/PreciosContext";
import { AlertTriangle, CloudUpload } from "lucide-react";

export default function EstadoNube() {
  const { nube } = useReservas();
  const { error: errorPrecios } = usePrecios();
  const error = nube.error || errorPrecios;
  if (!error && !nube.guardando) return null;
  return (
    <div className="fixed z-50 right-3 top-16 lg:top-3 max-w-sm">
      {error ? (
        <div className="flex gap-2 items-start rounded-xl px-3 py-2 text-xs bg-amber-500/15 border border-amber-400/40 text-amber-200 backdrop-blur-xl">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" /> <span>{error}</span>
        </div>
      ) : (
        <div className="flex gap-2 items-center rounded-full px-3 py-1.5 text-xs bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 backdrop-blur-xl">
          <CloudUpload className="w-4 h-4" /> Guardando…
        </div>
      )}
    </div>
  );
}

// Botón Claro / Oscuro del menú (escritorio y celular).
import { useState } from "react";
import { Sun, Moon } from "lucide-react";
import { ponerTema, temaActual } from "../utilidades/tema";

export default function BotonTema({ compacto = false, className = "" }) {
  const [tema, setTema] = useState(temaActual);
  const otro = tema === "claro" ? "oscuro" : "claro";
  const Icono = tema === "claro" ? Moon : Sun;
  const texto = otro === "oscuro" ? "Modo oscuro" : "Modo claro";
  return (
    <button onClick={() => setTema(ponerTema(otro))} title={texto} aria-label={texto}
      className={`flex items-center gap-1.5 text-gray-500 hover:text-gray-200 transition-colors rounded-lg ${compacto ? "p-1.5 border border-gray-700" : "px-2 py-1.5 text-xs hover:bg-gray-800/50"} ${className}`}>
      <Icono className="w-4 h-4" />
      {!compacto && <span>{otro === "oscuro" ? "Oscuro" : "Claro"}</span>}
    </button>
  );
}

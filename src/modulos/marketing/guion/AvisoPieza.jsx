// Qué pieza del plan se está produciendo y con qué se va a hacer el guion (cine y animados).
export default function AvisoPieza({ pieza, base }) {
  if (!pieza) return null;
  return (
    <div className="glass-card p-4 space-y-1">
      <p className="text-xs text-gray-400">Pieza del plan {pieza.codigo && <span className="font-mono font-semibold text-lime-300">{pieza.codigo}</span>}</p>
      <p className="text-sm font-semibold text-white">{pieza.tema}</p>
      {pieza.propuesta?.gancho && <p className="text-sm text-gray-300">Gancho aprobado: “{pieza.propuesta.gancho}”</p>}
      {base && <p className="text-xs text-lime-300">Ya tiene guion: al crear el video se usan las mismas palabras.</p>}
    </div>
  );
}

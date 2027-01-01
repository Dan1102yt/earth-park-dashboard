// Historial de la tienda por semana (lunes a domingo). Solo consulta: no toca la fecha con la que se registran ventas.
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { ventasDelRango } from "./datos";
import { hoyISO, lunesDe, sumarDias, rangoSemanas, textoSemana, ventasPorDia, ventasPorSemana, productosVendidos, resumenVentas } from "./calculoTienda";
import { ListaVentas, ResumenVentas } from "./ListaVentas";

const SEMANAS = 8; // semanas que se ven juntas en la lista para comparar
const titulo = "text-sm font-bold text-lime-300 uppercase tracking-wide";
const textoDia = (dia) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
const cuantas = (k) => `${k} ${k === 1 ? "venta" : "ventas"}`;

export default function HistorialVentas({ fecha, onFecha, esAdmin, version, onEditar, onBorrar }) {
  const hoy = hoyISO();
  const actual = lunesDe(hoy);
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(fecha || "") && fecha <= hoy;
  const semana = valida ? lunesDe(fecha) : actual;
  // Las últimas semanas; si se consulta una más vieja, la lista termina en esa
  const primeraReciente = sumarDias(actual, -7 * (SEMANAS - 1));
  const primera = semana >= primeraReciente ? primeraReciente : sumarDias(semana, -7 * (SEMANAS - 1));

  const [datos, setDatos] = useState(null); // { primera, ventas }
  const [error, setError] = useState("");

  useEffect(() => {
    let vigente = true;
    setError("");
    const { desde, hasta } = rangoSemanas(primera, SEMANAS);
    ventasDelRango(desde, hasta)
      .then((ventas) => { if (vigente) setDatos({ primera, ventas }); })
      .catch((e) => { if (vigente) { setDatos(null); setError(e.message); } });
    return () => { vigente = false; };
  }, [primera, version]);

  const listo = datos?.primera === primera;
  const porSemana = ventasPorSemana(listo ? datos.ventas : []);
  const ventas = porSemana.get(semana) || [];
  const semanas = Array.from({ length: SEMANAS }, (_, i) => sumarDias(primera, 7 * (SEMANAS - 1 - i)));
  const total = (lista) => resumenVentas(lista).total;
  const flecha = "p-2.5 rounded-xl border border-white/10 text-gray-300 disabled:opacity-30";

  return (
    <div className="space-y-4">
      <div className="glass-card p-4">
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => onFecha(sumarDias(semana, -7))} className={flecha} aria-label="Semana anterior"><ChevronLeft className="w-5 h-5" /></button>
          <div className="text-center">
            <p className="text-xs text-gray-400">{semana === actual ? "Esta semana" : "Semana"}</p>
            <h2 className="text-base font-bold text-white">{textoSemana(semana)}</h2>
          </div>
          <button onClick={() => onFecha(sumarDias(semana, 7))} disabled={semana >= actual} className={flecha} aria-label="Semana siguiente"><ChevronRight className="w-5 h-5" /></button>
        </div>
        <div className="flex items-end justify-between gap-3 mt-3">
          <label className="text-xs text-gray-400">Ir a una fecha
            <input type="date" value={valida ? fecha : hoy} max={hoy} onChange={(e) => e.target.value && onFecha(e.target.value)}
              className="block mt-1 bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2 text-base text-white focus:outline-none focus:border-lime-400/60" />
          </label>
          {semana !== actual && <button onClick={() => onFecha()} className="btn-secondary text-sm">Esta semana</button>}
        </div>
      </div>

      {error && <p className="text-sm text-amber-300 glass-card p-3">{error}</p>}
      {!listo && !error && <p className="text-sm text-gray-400">Cargando ventas…</p>}

      {listo && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3 space-y-4">
            <section className="glass-card p-4">
              <div className="flex items-end justify-between gap-2 mb-3">
                <span className="text-sm text-gray-400">{cuantas(ventas.length)}</span>
                <span className="text-3xl font-bold text-lime-300">{formatCOP(total(ventas))}</span>
              </div>
              <ResumenVentas ventas={ventas} esAdmin={esAdmin} />
              {!ventas.length && <p className="text-sm text-gray-500">No hubo ventas esta semana.</p>}
            </section>
            {[...ventasPorDia(ventas)].map(([dia, lista]) => (
              <section key={dia} className="glass-card p-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-bold text-white first-letter:uppercase">{textoDia(dia)}</h3>
                  <span className="text-lime-300 font-bold">{formatCOP(total(lista))}</span>
                </div>
                <ListaVentas ventas={lista} esAdmin={esAdmin} onEditar={onEditar} onBorrar={onBorrar} />
              </section>
            ))}
          </div>

          <div className="lg:col-span-2 space-y-4">
            {ventas.length > 0 && (
              <section className="glass-card p-4">
                <h3 className={`${titulo} mb-3`}>Productos vendidos</h3>
                <div className="space-y-2">
                  {productosVendidos(ventas).map((p) => (
                    <div key={p.nombre} className="flex justify-between gap-3 text-sm">
                      <span className="text-gray-200">{p.cantidad}× {p.nombre}</span>
                      <span className={`whitespace-nowrap ${p.faltaPrecio ? "text-amber-300" : "text-gray-200"}`}>
                        {!p.faltaPrecio ? formatCOP(p.total) : p.total ? `${formatCOP(p.total)} + falta precio` : "Falta precio"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
            <section className="glass-card p-4">
              <h3 className={`${titulo} mb-3`}>{primera === primeraReciente ? `Últimas ${SEMANAS} semanas` : "Semanas anteriores"}</h3>
              <div className="space-y-1">
                {semanas.map((s) => {
                  const lista = porSemana.get(s) || [];
                  return (
                    <button key={s} onClick={() => onFecha(s)} aria-current={s === semana ? "true" : undefined}
                      className={`w-full flex items-center justify-between gap-2 text-sm text-left rounded-xl px-3 py-2.5 border ${s === semana ? "border-lime-400 bg-lime-400/10" : "border-transparent"}`}>
                      <span className="text-gray-200">{textoSemana(s)}
                        <span className="block text-xs text-gray-500">{lista.length ? cuantas(lista.length) : "Sin ventas"}</span>
                      </span>
                      <span className={lista.length ? "text-white font-semibold" : "text-gray-500"}>{formatCOP(total(lista))}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

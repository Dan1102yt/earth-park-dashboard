// Datos de la reserva que no vienen de la cotización: canal (si falta), anticipo, cuenta de pago y cenas.
// Se usan al marcar "Reservó" en la cotización y en "Editar" del detalle de la reserva.
import { CANALES_VENTA } from "../../compartido/utilidades/origenReservas";

export const CUENTAS_PAGO = [
  { id: "nequi", nombre: "Nequi" },
  { id: "bancolombia", nombre: "Bancolombia" },
  { id: "efectivo", nombre: "Efectivo" },
  { id: "otro", nombre: "Otro" },
];

export const AYUDA_CANAL = "Referido: sabes quién lo recomendó. Voz a voz: oyó hablar de Earth Park, sin una persona concreta.";

const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";
const etiqueta = "text-xs text-gray-400 mb-1 block";
const ent = (v) => (v === "" ? "" : Math.max(0, Math.round(Number(v) || 0)));

/**
 * valores: { canal, anticipo_cop, cuenta_pago, n_hamburguesa, n_pechuga }
 * pedirCanal: muestra el canal (al reservar solo si falta; al editar, siempre)
 */
export default function CamposReserva({ valores, onCambiar, pedirCanal = false, total = null, personas = null }) {
  const set = (k, v) => onCambiar({ ...valores, [k]: v });
  const cenas = (Number(valores.n_hamburguesa) || 0) + (Number(valores.n_pechuga) || 0);
  return (
    <div className="space-y-3">
      {pedirCanal && (
        <label className="block"><span className={etiqueta}>¿Por dónde llegó este cliente?</span>
          <select className={campo} value={valores.canal || ""} onChange={(e) => set("canal", e.target.value || null)}>
            <option value="">Sin canal</option>
            {CANALES_VENTA.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
          <span className="text-[11px] text-gray-500 mt-1 block">{AYUDA_CANAL}</span>
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className={etiqueta}>Anticipo recibido</span>
          <input type="number" inputMode="numeric" min={0} step={1000} className={campo} value={valores.anticipo_cop ?? ""} onChange={(e) => set("anticipo_cop", ent(e.target.value))} />
          {total != null && <span className="text-[11px] text-gray-500 mt-1 block">Total: ${Math.round(total).toLocaleString("es-CO")}</span>}
        </label>
        <label className="block"><span className={etiqueta}>Cuenta de pago</span>
          <select className={campo} value={valores.cuenta_pago || ""} onChange={(e) => set("cuenta_pago", e.target.value)}>
            <option value="">— Seleccionar —</option>
            {CUENTAS_PAGO.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </label>
        <label className="block"><span className={etiqueta}>Cenas de hamburguesa</span>
          <input type="number" inputMode="numeric" min={0} className={campo} value={valores.n_hamburguesa ?? 0} onChange={(e) => set("n_hamburguesa", ent(e.target.value))} />
        </label>
        <label className="block"><span className={etiqueta}>Cenas de pechuga</span>
          <input type="number" inputMode="numeric" min={0} className={campo} value={valores.n_pechuga ?? 0} onChange={(e) => set("n_pechuga", ent(e.target.value))} />
        </label>
      </div>
      {personas != null && cenas > personas && <p className="text-xs text-amber-300">Hay más cenas ({cenas}) que personas ({personas}).</p>}
    </div>
  );
}

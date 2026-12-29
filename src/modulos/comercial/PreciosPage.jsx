// Precios: catálogo de actividades (precio y costo), itinerario y fotos de cada plan, y descuentos por tipo de cliente.
// Es la fuente única: las cotizaciones copian de aquí el precio del momento.
import { useCallback, useEffect, useState } from "react";
import { Save, Plus, Trash2, ImageIcon, Upload } from "lucide-react";
import { useAuth } from "../../compartido/contexto/AuthContext";
import PageHeader from "../../compartido/componentes/PageHeader";
import { cargarCatalogo, cargarPlanes, cargarDescuentos, guardarCatalogo, guardarPlan, guardarDescuento, borrarCatalogo, urlFoto, cargarEmpresa, guardarEmpresa, subirLogo } from "./datos";
import { completarEmpresa, CANALES, iconoGenerico, ENLACES_POSTVISITA } from "./empresa";
import { pesos, UNIDADES, CODIGO_GUIA } from "./calculo";
import ElegirFoto from "./ElegirFoto";
import { usePrecios } from "../../compartido/contexto/PreciosContext";
import { valorActual, valorPorDefecto } from "../../configuracion/parametros";
import { topeDe, TOPE_COSTO_RESERVA } from "../../compartido/utilidades/origenReservas";
import { listaHabitaciones, capacidadTotal, precioAdicional } from "../../configuracion/habitacionesConfig";
import { cargarProductos, guardarProducto, borrarProducto } from "../tienda/datos";

const campo = "w-full bg-black/30 border border-emerald-900/60 rounded-lg px-2.5 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-lime-400/60";

export default function PreciosPage() {
  const { usuario } = useAuth();
  const [pestana, setPestana] = useState("actividades");
  const [catalogo, setCatalogo] = useState([]);
  const [planes, setPlanes] = useState([]);
  const [descuentos, setDescuentos] = useState([]);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  const cargar = useCallback(async () => {
    try {
      const [c, p, d] = await Promise.all([cargarCatalogo(), cargarPlanes(), cargarDescuentos()]);
      setCatalogo(c); setPlanes(p); setDescuentos(d);
      setError(c.length ? "" : "El catálogo está vacío. Corre privado/08_datos_iniciales.sql en Supabase → SQL Editor.");
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const avisar = (t) => { setAviso(t); setTimeout(() => setAviso(""), 2500); };
  const conError = (fn) => async (...a) => { setError(""); try { await fn(...a); } catch (e) { setError(e.message); } };

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader title="Precios" subtitle="Un solo lugar para los precios. Cambiarlos aquí no altera cotizaciones ya hechas." />
      <div className="flex gap-2 mb-4 overflow-x-auto">
        {[["actividades", "Actividades"], ["planes", "Planes"], ["habitaciones", "Habitaciones"], ["reservas", "Reservas y costos"], ["tienda", "Tienda"], ["descuentos", "Descuentos"], ["empresa", "Empresa"]].map(([k, v]) => (
          <button key={k} onClick={() => setPestana(k)}
            className={`text-sm px-4 py-2 rounded-full border ${pestana === k ? "border-lime-400 text-lime-300 bg-lime-400/10" : "border-white/10 text-gray-400"}`}>{v}</button>
        ))}
      </div>
      {error && <p className="text-sm text-amber-300 glass-card p-3 mb-4">{error}</p>}
      {aviso && <p className="text-sm text-lime-300 mb-3">{aviso}</p>}

      {pestana === "actividades" && (
        <Actividades catalogo={catalogo}
          onGuardar={conError(async (item) => {
            const g = await guardarCatalogo(item, usuario?.nombre || usuario?.username);
            setCatalogo((c) => (c.some((x) => x.codigo === g.codigo) ? c.map((x) => (x.codigo === g.codigo ? g : x)) : [...c, g]));
            avisar(`${g.actividad}: guardado`);
          })}
          onBorrar={conError(async (codigo) => {
            if (planes.some((p) => p.itinerario.flat().includes(codigo))) { setError("Esa actividad está en un plan. Quítala del plan o desactívala."); return; }
            if (!window.confirm("¿Borrar esta actividad del catálogo?")) return;
            await borrarCatalogo(codigo);
            setCatalogo((c) => c.filter((x) => x.codigo !== codigo));
          })} />
      )}
      {pestana === "planes" && planes.map((p) => (
        <PlanEditor key={p.id} plan={p} catalogo={catalogo}
          onGuardar={conError(async (plan) => {
            const g = await guardarPlan(plan);
            setPlanes((ps) => ps.map((x) => (x.id === g.id ? g : x)));
            avisar(`${g.nombre} (${g.subtitulo}): guardado`);
          })} />
      ))}
      {pestana === "habitaciones" && <Habitaciones usuario={usuario} onAviso={avisar} onError={setError} />}
      {pestana === "reservas" && <ReservasYCostos usuario={usuario} onAviso={avisar} onError={setError} />}
      {pestana === "tienda" && <ProductosTienda usuario={usuario} onAviso={avisar} onError={setError} />}
      {pestana === "empresa" && <Empresa onAviso={avisar} onError={setError} />}
      {pestana === "descuentos" && (
        <div className="glass-card p-4 space-y-2">
          {descuentos.map((d) => <FilaDescuento key={d.id} d={d} onGuardar={conError(async (x) => { const g = await guardarDescuento(x); setDescuentos((ds) => ds.map((y) => (y.id === g.id ? g : y))); avisar("Descuento guardado"); })} />)}
          <p className="text-xs text-gray-500 pt-2">El descuento se aplica a las actividades. El guía va aparte.</p>
        </div>
      )}
    </div>
  );
}

function Actividades({ catalogo, onGuardar, onBorrar }) {
  const [nueva, setNueva] = useState(null);
  return (
    <div className="space-y-2">
      <div className="hidden md:grid grid-cols-[1fr_150px_110px_110px_90px_70px] gap-2 px-3 text-xs text-gray-400 uppercase">
        <span>Actividad</span><span>Unidad</span><span className="text-right">Precio</span><span className="text-right">Costo</span><span className="text-right">Margen</span><span />
      </div>
      {catalogo.map((c) => <FilaActividad key={c.codigo} item={c} onGuardar={onGuardar} onBorrar={onBorrar} />)}
      {nueva ? (
        <FilaActividad item={nueva} nueva onGuardar={async (x) => { if (!x.codigo?.trim()) return; await onGuardar({ ...x, codigo: x.codigo.trim().toUpperCase(), orden: catalogo.length + 1 }); setNueva(null); }} onBorrar={() => setNueva(null)} />
      ) : (
        <button onClick={() => setNueva({ codigo: "", actividad: "", unidad: "persona", precio: 0, costo: null, nota: "", activo: true })}
          className="btn-secondary flex items-center gap-2 text-sm"><Plus className="w-4 h-4" /> Nueva actividad</button>
      )}
    </div>
  );
}

function FilaActividad({ item, nueva, onGuardar, onBorrar }) {
  const [x, setX] = useState(item);
  useEffect(() => setX(item), [item]);
  const cambio = nueva || JSON.stringify(x) !== JSON.stringify(item);
  const margen = x.costo == null || !x.precio ? null : x.precio - x.costo;
  const num = (v) => (v === "" ? null : Math.max(0, Number(v) || 0));

  return (
    <div className={`glass-card p-3 ${x.activo ? "" : "opacity-50"}`}>
      <div className="grid grid-cols-2 md:grid-cols-[1fr_150px_110px_110px_90px_70px] gap-2 items-center">
        <div className="col-span-2 md:col-span-1 flex gap-2">
          {nueva && <input className={`${campo} !w-20`} placeholder="Código" value={x.codigo} onChange={(e) => setX({ ...x, codigo: e.target.value })} />}
          <input className={campo} value={x.actividad} placeholder="Nombre (así sale en la propuesta)" onChange={(e) => setX({ ...x, actividad: e.target.value })} />
        </div>
        <select className={`${campo} col-span-2 md:col-span-1`} value={x.unidad} onChange={(e) => setX({ ...x, unidad: e.target.value })}>
          {Object.entries(UNIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="block"><span className="md:hidden text-xs text-gray-400">Precio</span>
          <input type="number" min={0} step={1000} className={`${campo} text-right`} value={x.precio ?? 0} onChange={(e) => setX({ ...x, precio: num(e.target.value) ?? 0 })} /></label>
        <label className="block"><span className="md:hidden text-xs text-gray-400">Costo</span>
          <input type="number" min={0} step={1000} className={`${campo} text-right ${x.costo == null ? "!border-amber-500/60" : ""}`} placeholder="falta" value={x.costo ?? ""} onChange={(e) => setX({ ...x, costo: num(e.target.value) })} /></label>
        <span className={`text-sm text-right ${margen == null ? "text-gray-500" : margen < 0 ? "text-red-400" : "text-lime-300"}`}>
          {margen == null ? "—" : `${pesos(margen)}`}{margen != null && x.precio ? <span className="block text-[11px] text-gray-500">{Math.round((margen / x.precio) * 100)} %</span> : null}
        </span>
        <div className="flex justify-end gap-1">
          {cambio && <button onClick={() => onGuardar(x)} className="p-2 rounded-lg bg-lime-400 text-emerald-950" aria-label="Guardar"><Save className="w-4 h-4" /></button>}
          <button onClick={() => onBorrar(x.codigo)} className="p-2 text-gray-500 hover:text-red-400" aria-label="Borrar"><Trash2 className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="flex gap-3 items-center mt-2">
        <input className={`${campo} !py-1.5 text-xs`} placeholder="Nota interna" value={x.nota || ""} onChange={(e) => setX({ ...x, nota: e.target.value })} />
        {!nueva && (
          <label className="flex items-center gap-1.5 text-xs text-gray-400 flex-shrink-0">
            <input type="checkbox" className="accent-lime-400" checked={!!x.activo} onChange={(e) => setX({ ...x, activo: e.target.checked })} /> Activa
          </label>
        )}
        <span className="text-[11px] text-gray-600 flex-shrink-0">{item.codigo}</span>
      </div>
    </div>
  );
}

function PlanEditor({ plan, catalogo, onGuardar }) {
  const [p, setP] = useState(plan);
  const [eligiendo, setEligiendo] = useState(null);
  useEffect(() => setP(plan), [plan]);
  const cambio = JSON.stringify(p) !== JSON.stringify(plan);
  const porCodigo = Object.fromEntries(catalogo.map((c) => [c.codigo, c]));
  const itin = p.itinerario || [];
  const ponerItin = (nuevo) => setP({ ...p, itinerario: nuevo });
  const valorDia = (codigos) => codigos.reduce((s, k) => s + (porCodigo[k] && porCodigo[k].unidad !== "grupo_dia" ? Number(porCodigo[k].precio) || 0 : 0), 0);

  const ponerFoto = (ref) => {
    const { tipo, i } = eligiendo;
    const fotos = { ...(p.fotos || {}) };
    if (tipo === "portada") fotos.portada = ref;
    else { const arr = [...(fotos[tipo] || [])]; arr[i] = ref; fotos[tipo] = arr; }
    setP({ ...p, fotos });
    setEligiendo(null);
  };
  const Mini = ({ r, et, onClick }) => (
    <button onClick={onClick} className="relative rounded-lg overflow-hidden border border-emerald-900/60 aspect-[4/3] bg-black/30">
      {r ? <img src={urlFoto(r)} alt="" className="w-full h-full object-cover" /> : <ImageIcon className="w-5 h-5 text-gray-500 m-auto" />}
      <span className="absolute bottom-0 inset-x-0 bg-negro/60 text-[10px] text-blanco py-0.5 px-1.5 text-left">{et}</span>
    </button>
  );

  return (
    <section className="glass-card p-4 sm:p-5 mb-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-white font-bold">{p.nombre}</h2>
          <p className="text-xs text-gray-400">{p.subtitulo}</p>
        </div>
        {cambio && <button onClick={() => onGuardar(p)} className="btn-primary !py-2 !px-4 text-sm flex items-center gap-2"><Save className="w-4 h-4" /> Guardar</button>}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {itin.map((codigos, d) => (
          <div key={d} className="bg-black/20 rounded-xl p-3">
            <div className="flex justify-between text-sm mb-2">
              <span className="font-semibold text-orange-300">Día {d + 1}</span>
              <span className="text-gray-400">{pesos(valorDia(codigos))} por persona</span>
            </div>
            <ul className="space-y-1">
              {codigos.map((k, i) => (
                <li key={`${k}${i}`} className="flex items-center gap-2 text-sm text-gray-200">
                  <span className="flex-1 truncate">{porCodigo[k]?.actividad || k}{k === CODIGO_GUIA ? " (no se suma: el guía va aparte)" : ""}</span>
                  <span className="text-xs text-gray-500">{porCodigo[k]?.precio ? pesos(porCodigo[k].precio) : "incl."}</span>
                  <button onClick={() => ponerItin(itin.map((c, j) => (j === d ? c.filter((_, z) => z !== i) : c)))} className="p-1 text-gray-500 hover:text-red-400" aria-label="Quitar"><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
            <select className={`${campo} mt-2 !py-1.5 text-gray-300`} value="" onChange={(e) => e.target.value && ponerItin(itin.map((c, j) => (j === d ? [...c, e.target.value] : c)))}>
              <option value="">+ Agregar…</option>
              {catalogo.filter((c) => c.activo && c.codigo !== CODIGO_GUIA).map((c) => <option key={c.codigo} value={c.codigo}>{c.actividad}</option>)}
            </select>
          </div>
        ))}
      </div>

      <div className="grid sm:grid-cols-[180px_1fr] gap-3 mt-4">
        <label className="block"><span className="text-xs text-gray-400">Precio en la web (por persona)</span>
          <input type="number" min={0} step={1000} className={campo} value={p.precio_referencia ?? ""} placeholder="—"
            onChange={(e) => setP({ ...p, precio_referencia: e.target.value === "" ? null : Number(e.target.value) })} /></label>
        <label className="block"><span className="text-xs text-gray-400">Saludo por defecto ({"{cliente}"} = nombre)</span>
          <textarea rows={2} className={campo} value={p.mensaje || ""} onChange={(e) => setP({ ...p, mensaje: e.target.value })} /></label>
      </div>

      <p className="text-xs text-gray-400 mt-4 mb-2">Fotos por defecto (en cada cotización se pueden cambiar)</p>
      <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
        <Mini r={p.fotos?.portada} et="Portada" onClick={() => setEligiendo({ tipo: "portada" })} />
        {itin.map((_, i) => <Mini key={`d${i}`} r={p.fotos?.dias?.[i]} et={`Día ${i + 1}`} onClick={() => setEligiendo({ tipo: "dias", i })} />)}
        {[0, 1, 2].map((i) => <Mini key={`t${i}`} r={p.fotos?.tira?.[i]} et={`Final ${i + 1}`} onClick={() => setEligiendo({ tipo: "tira", i })} />)}
      </div>
      {eligiendo && <ElegirFoto titulo={`Foto para ${p.nombre}`} onElegir={ponerFoto} onCerrar={() => setEligiendo(null)} />}
    </section>
  );
}

function FilaDescuento({ d, onGuardar }) {
  const [x, setX] = useState(d);
  useEffect(() => setX(d), [d]);
  const cambio = JSON.stringify(x) !== JSON.stringify(d);
  return (
    <div className="flex items-center gap-2">
      <input className={campo} value={x.nombre} onChange={(e) => setX({ ...x, nombre: e.target.value })} />
      <input type="number" min={0} max={100} className={`${campo} !w-20 text-right`} value={Math.round(Number(x.porcentaje) * 1000) / 10}
        onChange={(e) => setX({ ...x, porcentaje: Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100 })} />
      <span className="text-gray-400 text-sm">%</span>
      {cambio && <button onClick={() => onGuardar(x)} className="p-2 rounded-lg bg-lime-400 text-emerald-950" aria-label="Guardar"><Save className="w-4 h-4" /></button>}
    </div>
  );
}

function Empresa({ onAviso, onError }) {
  const [e, setE] = useState(null);
  const [original, setOriginal] = useState(null);
  const [subiendo, setSubiendo] = useState("");
  useEffect(() => { cargarEmpresa().then((d) => { const c = completarEmpresa(d || {}); setE(c); setOriginal(c); }); }, []);
  if (!e) return <p className="text-gray-400 text-sm">Cargando…</p>;
  const cambio = JSON.stringify(e) !== JSON.stringify(original);
  const pago = (k, campoP, v) => setE({ ...e, pagos: { ...e.pagos, [k]: { ...e.pagos[k], [campoP]: v } } });

  const guardar = async () => {
    onError("");
    try { const g = completarEmpresa(await guardarEmpresa(e)); setE(g); setOriginal(g); onAviso("Datos de la empresa guardados"); } catch (x) { onError(x.message); }
  };
  const logo = async (clave, archivo) => {
    if (!archivo) return;
    setSubiendo(clave);
    try { const url = await subirLogo(clave, archivo); setE((x) => ({ ...x, logos: { ...x.logos, [clave]: url } })); } catch (x) { onError(x.message); }
    setSubiendo("");
  };
  const Logo = ({ clave }) => (
    <label className="relative w-11 h-11 flex-shrink-0 rounded-lg bg-white/90 flex items-center justify-center cursor-pointer overflow-hidden" title="Subir logo">
      <img src={e.logos[clave] || iconoGenerico(clave)} alt="" className="w-8 h-8 object-contain" />
      <span className="absolute inset-x-0 bottom-0 bg-black/60 flex justify-center">{subiendo === clave ? <span className="text-[9px] text-white">…</span> : <Upload className="w-2.5 h-2.5 text-white" />}</span>
      <input type="file" accept="image/*" className="hidden" onChange={(ev) => logo(clave, ev.target.files?.[0])} />
    </label>
  );

  return (
    <div className="space-y-4">
      <section className="glass-card p-4 sm:p-5">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide mb-3">Medios de pago (salen en la propuesta)</h2>
        <div className="space-y-3">
          <div className="flex gap-3 items-start">
            <Logo clave="bancolombia" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
              <input className={campo} value={e.pagos.banco.nombre} placeholder="Banco" onChange={(x) => pago("banco", "nombre", x.target.value)} />
              <input className={campo} value={e.pagos.banco.tipo} placeholder="Tipo de cuenta" onChange={(x) => pago("banco", "tipo", x.target.value)} />
              <input className={campo} value={e.pagos.banco.numero} placeholder="Número" onChange={(x) => pago("banco", "numero", x.target.value)} />
              <input className={campo} value={e.pagos.banco.titular} placeholder="Titular (opcional)" onChange={(x) => pago("banco", "titular", x.target.value)} />
            </div>
          </div>
          <div className="flex gap-3 items-start">
            <Logo clave="nequi" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
              <input className={campo} value={e.pagos.nequi.nombre} placeholder="Billetera" onChange={(x) => pago("nequi", "nombre", x.target.value)} />
              <input className={campo} value={e.pagos.nequi.numero} placeholder="Número" onChange={(x) => pago("nequi", "numero", x.target.value)} />
              <input className={`${campo} col-span-2`} value={e.pagos.nequi.titular} placeholder="Titular (opcional)" onChange={(x) => pago("nequi", "titular", x.target.value)} />
            </div>
          </div>
        </div>
      </section>
      <section className="glass-card p-4 sm:p-5">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide mb-3">Redes y contacto</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {CANALES.map((c) => (
            <div key={c.clave} className="flex gap-3 items-center">
              <Logo clave={c.clave} />
              <label className="flex-1"><span className="text-xs text-gray-400">{c.nombre} (vacío = no sale)</span>
                <input className={campo} value={e.contacto[c.clave] || ""} onChange={(x) => setE({ ...e, contacto: { ...e.contacto, [c.clave]: x.target.value } })} /></label>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-500 mt-3">Toca cada cuadro para subir el logo oficial (PNG con fondo transparente). Mientras no lo subas, sale un ícono genérico.</p>
      </section>
      <section className="glass-card p-4 sm:p-5">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide mb-1">Postvisita: enlaces del agradecimiento</h2>
        <p className="text-xs text-gray-500 mb-3">Van en el mensaje de agradecimiento después de cada visita. No salen en la propuesta. Pega el enlace completo (https://…).</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {ENLACES_POSTVISITA.map((c) => (
            <label key={c.clave} className="block"><span className="text-xs text-gray-400">{c.nombre}</span>
              <input className={campo} inputMode="url" value={e.postvisita[c.clave] || ""} placeholder="https://"
                onChange={(x) => setE({ ...e, postvisita: { ...e.postvisita, [c.clave]: x.target.value } })} /></label>
          ))}
        </div>
      </section>
      {cambio && <button onClick={guardar} className="btn-primary flex items-center gap-2"><Save className="w-4 h-4" /> Guardar datos de la empresa</button>}
    </div>
  );
}

// Productos de la tienda de souvenirs: precio y costo de cada uno (la caja de /tienda los lee de aquí)
function ProductosTienda({ usuario, onAviso, onError }) {
  const [lista, setLista] = useState([]);
  const [nuevo, setNuevo] = useState(null);
  useEffect(() => { cargarProductos().then(setLista).catch((e) => onError(e.message)); }, [onError]);

  const guardar = async (p) => {
    onError("");
    try {
      const g = await guardarProducto(p, usuario?.nombre || usuario?.username);
      setLista((l) => (l.some((x) => x.id === g.id) ? l.map((x) => (x.id === g.id ? g : x)) : [...l, g]));
      setNuevo(null);
      onAviso(`${g.nombre}: guardado`);
    } catch (e) { onError(e.message); }
  };
  const borrar = async (p) => {
    if (!p.id) { setNuevo(null); return; }
    if (!window.confirm(`¿Borrar "${p.nombre}"? Las ventas ya hechas no cambian.`)) return;
    try { await borrarProducto(p.id); setLista((l) => l.filter((x) => x.id !== p.id)); } catch (e) { onError(e.message); }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-400">Los productos sin precio no se pueden vender en la caja. Los sin costo no cuentan para la utilidad.</p>
      <div className="hidden md:grid grid-cols-[1fr_110px_110px_90px_70px] gap-2 px-3 text-xs text-gray-400 uppercase">
        <span>Producto</span><span className="text-right">Precio</span><span className="text-right">Costo</span><span className="text-right">Margen</span><span />
      </div>
      {lista.map((p) => <FilaProducto key={p.id} item={p} onGuardar={guardar} onBorrar={borrar} />)}
      {nuevo ? <FilaProducto item={nuevo} nueva onGuardar={(x) => x.nombre?.trim() && guardar({ ...x, nombre: x.nombre.trim(), orden: lista.length + 1 })} onBorrar={() => setNuevo(null)} />
        : <button onClick={() => setNuevo({ nombre: "", precio: null, costo: null, nota: "", activo: true })} className="btn-secondary flex items-center gap-2 text-sm"><Plus className="w-4 h-4" /> Nuevo producto</button>}
    </div>
  );
}

function FilaProducto({ item, nueva, onGuardar, onBorrar }) {
  const [x, setX] = useState(item);
  useEffect(() => setX(item), [item]);
  const cambio = nueva || JSON.stringify(x) !== JSON.stringify(item);
  const margen = x.costo == null || x.precio == null ? null : x.precio - x.costo;
  const num = (v) => (v === "" ? null : Math.max(0, Number(v) || 0));
  return (
    <div className={`glass-card p-3 ${x.activo ? "" : "opacity-50"}`}>
      <div className="grid grid-cols-2 md:grid-cols-[1fr_110px_110px_90px_70px] gap-2 items-center">
        <input className={`${campo} col-span-2 md:col-span-1`} placeholder="Nombre del producto" value={x.nombre} onChange={(e) => setX({ ...x, nombre: e.target.value })} />
        <label className="block"><span className="md:hidden text-xs text-gray-400">Precio</span>
          <input type="number" min={0} step={1000} className={`${campo} text-right ${x.precio == null ? "!border-amber-500/60" : ""}`} placeholder="falta" value={x.precio ?? ""} onChange={(e) => setX({ ...x, precio: num(e.target.value) })} /></label>
        <label className="block"><span className="md:hidden text-xs text-gray-400">Costo</span>
          <input type="number" min={0} step={500} className={`${campo} text-right ${x.costo == null ? "!border-amber-500/60" : ""}`} placeholder="falta" value={x.costo ?? ""} onChange={(e) => setX({ ...x, costo: num(e.target.value) })} /></label>
        <span className={`text-sm text-right ${margen == null ? "text-gray-500" : margen < 0 ? "text-red-400" : "text-lime-300"}`}>
          {margen == null ? "—" : pesos(margen)}{margen != null && x.precio ? <span className="block text-[11px] text-gray-500">{Math.round((margen / x.precio) * 100)} %</span> : null}
        </span>
        <div className="flex justify-end gap-1">
          {cambio && <button onClick={() => onGuardar(x)} className="p-2 rounded-lg bg-lime-400 text-emerald-950" aria-label="Guardar"><Save className="w-4 h-4" /></button>}
          <button onClick={() => onBorrar(x)} className="p-2 text-gray-500 hover:text-red-400" aria-label="Borrar"><Trash2 className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="flex gap-3 items-center mt-2">
        <input className={`${campo} !py-1.5 text-xs`} placeholder="Nota (ej. varía por tamaño)" value={x.nota || ""} onChange={(e) => setX({ ...x, nota: e.target.value })} />
        {!nueva && <label className="flex items-center gap-1.5 text-xs text-gray-400 flex-shrink-0"><input type="checkbox" className="accent-lime-400" checked={!!x.activo} onChange={(e) => setX({ ...x, activo: e.target.checked })} /> Activo</label>}
      </div>
    </div>
  );
}

// Precios y costos que usan Reservas, Financiero y Cocina. Se guardan en Supabase (tabla parametros):
// cambiarlos aquí los cambia en todos los equipos. Lo que no se toque usa el valor por defecto del código.
const NOMBRES_PLAN = { visita: "Pasadía Earth Park", vive_earth_park: "Vive Earth Park", "2D1N": "2 días / 1 noche", "3D2N": "3 días / 2 noches" };
const NOMBRES_PRECIO = { experiencias: "Experiencias (por persona)", alimentacion: "Alimentación (por persona)", alojamiento: "Alojamiento por persona, noche (solo reservas antiguas)", guia_2D1N: "Guía 2D/1N (por noche)", guia_3D2N: "Guía 3D/2N (por noche)", externo_noche: "Alojamiento externo (noche)" };
const NOMBRES_CAT = { GASTRONOMIA: "Gastronomía", AGENCIA_TURISMO: "Agencia de turismo", ENTRADAS: "Entradas", ARTESANIA: "Artesanía", HOTELERIA: "Hotelería" };

function Num({ label, value, onChange, placeholder, cambiado }) {
  return (
    <label className="block">
      <span className="text-xs text-gray-400 block mb-1">{label}</span>
      <input type="number" min={0} step={500} placeholder={placeholder} value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Math.max(0, Number(e.target.value) || 0))}
        className={`${campo} text-right ${cambiado ? "!border-lime-400/70" : ""}`} />
    </label>
  );
}

// Habitaciones: tarifa por pareja y por noche (con desayuno), capacidad y costo. Se guardan en parametros → "habitaciones".
function Habitaciones({ usuario, onAviso, onError }) {
  const { filas, guardar, restablecer, version } = usePrecios();
  const [cfg, setCfg] = useState(valorActual("habitaciones"));
  useEffect(() => { setCfg(valorActual("habitaciones")); }, [version]);
  const base = valorPorDefecto("habitaciones");
  const quien = usuario?.nombre || usuario?.username;
  const run = (fn, ok) => async () => { onError(""); try { await fn(); onAviso(ok); } catch (e) { onError(e.message); } };
  const setHab = (id, k, v) => setCfg((c) => ({ ...c, habitaciones: { ...c.habitaciones, [id]: { ...c.habitaciones[id], [k]: v } } }));
  const setAd = (k, v) => setCfg((c) => ({ ...c, adicional: { ...c.adicional, [k]: v } }));
  const lista = listaHabitaciones(cfg);
  const capacidad = capacidadTotal(cfg);
  const adicional = precioAdicional(cfg);
  const guardarTodo = () => {
    const habitaciones = {};
    for (const h of lista) habitaciones[h.id] = { precio_pareja: h.precio_pareja ?? 0, capacidad: h.capacidad ?? 0, activa: h.activa !== false, costo: h.costo ?? null };
    return guardar("habitaciones", { habitaciones, adicional: { hospedaje: cfg.adicional.hospedaje ?? 0, desayuno: cfg.adicional.desayuno ?? 0, costo: cfg.adicional.costo ?? null } }, quien);
  };
  const FaltaCosto = ({ v }) => (v == null ? <span className="text-[11px] text-amber-300">falta el costo</span> : null);

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-400">
        Tarifa por habitación y por noche, con desayuno. El precio de pareja cubre a las 2 primeras personas que pagan; cada persona adicional suma {pesos(adicional)} la noche.
        Una persona sola paga la tarifa de pareja. Los menores de 5 no pagan, pero ocupan cupo. Capacidad total: <b className="text-lime-300">{capacidad} personas</b>.
        Cambiar estos valores no altera cotizaciones ya hechas.
      </p>
      <section className="glass-card p-4 space-y-3">
        {lista.map((h) => {
          const b = base.habitaciones[h.id] || {};
          return (
            <div key={h.id} className="grid grid-cols-2 sm:grid-cols-[1.3fr_1fr_80px_1fr_auto] gap-2 items-end border-b border-white/5 pb-3 last:border-0">
              <div className="col-span-2 sm:col-span-1 pb-2">
                <p className="text-sm text-white font-semibold">{h.nombre}</p>
                <p className="text-[11px] text-gray-500">{h.camas}{h.admite_adicional === false ? " · no admite persona adicional" : ""}</p>
              </div>
              <Num label="Pareja, 1 noche" value={h.precio_pareja} onChange={(v) => setHab(h.id, "precio_pareja", v ?? 0)} cambiado={h.precio_pareja !== b.precio_pareja} />
              <Num label="Capacidad" value={h.capacidad} onChange={(v) => setHab(h.id, "capacidad", v ?? 0)} cambiado={h.capacidad !== b.capacidad} />
              <div>
                <Num label="Costo por noche (pareja)" value={h.costo} placeholder="falta el costo" onChange={(v) => setHab(h.id, "costo", v ?? null)} cambiado={h.costo !== b.costo} />
                <FaltaCosto v={h.costo} />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-200 pb-2.5">
                <input type="checkbox" checked={h.activa !== false} onChange={(e) => setHab(h.id, "activa", e.target.checked)} className="w-4 h-4 accent-lime-400" /> Activa
              </label>
            </div>
          );
        })}
      </section>
      <section className="glass-card p-4">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide mb-1">Persona adicional (por noche)</h2>
        <p className="text-[11px] text-gray-500 mb-2">Desde la tercera persona que paga. Ancestros no admite persona adicional.</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <Num label="Hospedaje" value={cfg.adicional.hospedaje} onChange={(v) => setAd("hospedaje", v ?? 0)} cambiado={cfg.adicional.hospedaje !== base.adicional.hospedaje} />
          <Num label="Desayuno" value={cfg.adicional.desayuno} onChange={(v) => setAd("desayuno", v ?? 0)} cambiado={cfg.adicional.desayuno !== base.adicional.desayuno} />
          <div>
            <Num label="Costo por noche" value={cfg.adicional.costo} placeholder="falta el costo" onChange={(v) => setAd("costo", v ?? null)} cambiado={cfg.adicional.costo !== base.adicional.costo} />
            <FaltaCosto v={cfg.adicional.costo} />
          </div>
        </div>
        <p className="text-xs text-gray-400 mt-2">Total por persona adicional: {pesos(adicional)} la noche.</p>
        <div className="flex gap-2 justify-end pt-2">
          {filas.some((f) => f.clave === "habitaciones") && <button onClick={run(() => restablecer("habitaciones"), "Se restauraron los valores por defecto")} className="btn-secondary text-sm">Restaurar por defecto</button>}
          <button onClick={run(guardarTodo, "Habitaciones guardadas en la nube")} className="btn-primary text-sm flex items-center gap-2"><Save className="w-4 h-4" /> Guardar</button>
        </div>
      </section>
    </div>
  );
}

function ReservasYCostos({ usuario, onAviso, onError }) {
  const { filas, guardar, restablecer, version } = usePrecios();
  const [planes, setPlanes] = useState(valorActual("planes"));
  const [config, setConfig] = useState(valorActual("config"));
  const [productos, setProductos] = useState(valorActual("costos_productos"));
  useEffect(() => { setPlanes(valorActual("planes")); setConfig(valorActual("config")); setProductos(valorActual("costos_productos")); }, [version]);
  const [tope, setTope] = useState(topeDe(filas));
  useEffect(() => { setTope(topeDe(filas)); }, [filas]);

  const base = { planes: valorPorDefecto("planes"), config: valorPorDefecto("config"), productos: valorPorDefecto("costos_productos") };
  const quien = usuario?.nombre || usuario?.username;
  const modificada = (clave) => filas.some((f) => f.clave === clave);
  const run = (fn, ok) => async () => { onError(""); try { await fn(); onAviso(ok); } catch (e) { onError(e.message); } };

  const setPlan = (id, campo2, v) => setPlanes((p) => ({ ...p, [id]: { ...p[id], [campo2]: v } }));
  const setCfg = (grupo, k, v) => setConfig((c) => ({ ...c, [grupo]: { ...c[grupo], [k]: v ?? 0 } }));
  const setProd = (cat, id, campo2, v) => setProductos((p) => ({ ...p, [cat]: { ...p[cat], [id]: { ...p[cat][id], [campo2]: v ?? 0 } } }));

  const guardarPlanes = () => {
    const valor = {};
    for (const [id, p] of Object.entries(planes)) if (!p.por_habitacion) valor[id] = { precio_por_persona: p.precio_por_persona, ...(p.costo_operativo != null ? { costo_operativo: p.costo_operativo } : {}) };
    return guardar("planes", valor, quien);
  };
  const guardarConfig = () => guardar("config", { precios: config.precios, costos_cena: config.costos_cena, costos_desayuno: config.costos_desayuno, benchmarks: config.benchmarks }, quien);
  const guardarProductos = () => {
    const valor = {};
    for (const [cat, items] of Object.entries(productos)) for (const [id, p] of Object.entries(items)) (valor[cat] ||= {})[id] = { venta: p.venta, costo: p.costo };
    return guardar("costos_productos", valor, quien);
  };

  const Pie = ({ clave, onGuardar }) => (
    <div className="flex gap-2 justify-end pt-2">
      {modificada(clave) && <button onClick={run(() => restablecer(clave), "Se restauraron los valores por defecto")} className="btn-secondary text-sm">Restaurar por defecto</button>}
      <button onClick={run(onGuardar, "Guardado en la nube")} className="btn-primary text-sm flex items-center gap-2"><Save className="w-4 h-4" /> Guardar</button>
    </div>
  );

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-400">Estos valores se guardan en Supabase: cambian en todos los equipos y en Reservas, Financiero y Cocina. Los marcados en verde difieren del valor por defecto.</p>

      <section className="glass-card p-4">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide mb-3">Planes: precio y costo por persona</h2>
        <div className="space-y-3">
          {Object.entries(planes).filter(([, p]) => !p.por_habitacion).map(([id, p]) => (
            <div key={id} className="grid grid-cols-2 gap-2">
              <p className="col-span-2 text-sm text-white">{NOMBRES_PLAN[id] || p.nombre}</p>
              <Num label="Precio por persona" value={p.precio_por_persona} onChange={(v) => setPlan(id, "precio_por_persona", v ?? 0)} cambiado={p.precio_por_persona !== base.planes[id]?.precio_por_persona} />
              <Num label="Costo operativo por persona" value={p.costo_operativo} onChange={(v) => setPlan(id, "costo_operativo", v)}
                placeholder="se calcula de lo que incluye" cambiado={p.costo_operativo !== base.planes[id]?.costo_operativo} />
            </div>
          ))}
        </div>
        <Pie clave="planes" onGuardar={guardarPlanes} />
      </section>

      <section className="glass-card p-4">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide mb-3">Precios base (2D/1N y 3D/2N)</h2>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(config.precios).map(([k, v]) => <Num key={k} label={NOMBRES_PRECIO[k] || k} value={v} onChange={(x) => setCfg("precios", k, x)} cambiado={v !== base.config.precios[k]} />)}
        </div>
        <h3 className="text-xs text-gray-400 uppercase tracking-wide mt-4 mb-2">Costos de insumos de cocina</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {["costos_cena", "costos_desayuno"].flatMap((g) => Object.entries(config[g]).map(([k, v]) => (
            <Num key={`${g}${k}`} label={`${g === "costos_cena" ? "Cena" : "Desayuno"} · ${k.replace(/_/g, " ")}`} value={v} onChange={(x) => setCfg(g, k, x)} cambiado={v !== base.config[g][k]} />
          )))}
        </div>
        <h3 className="text-xs text-gray-400 uppercase tracking-wide mt-4 mb-1">Benchmark del Financiero (% de los ingresos)</h3>
        <p className="text-[11px] text-gray-500 mb-2">Referencia de la industria como punto de partida. Cuando tengas varios meses de egresos completos, ajústalo a lo que Earth Park logra de verdad.</p>
        <div className="grid grid-cols-2 gap-2">
          {[["costo_total_meta", "Costo total: meta (%)"], ["costo_total_alerta", "Costo total: alerta (%)"], ["margen_minimo_pct", "Margen sano desde (%)"], ["margen_alerta_pct", "Margen crítico bajo (%)"]].map(([k, et]) => (
            <Num key={k} label={et} value={Math.round((config.benchmarks[k] ?? 0) * 1000) / 10}
              onChange={(x) => setCfg("benchmarks", k, Math.min(100, Math.max(0, x ?? 0)) / 100)}
              cambiado={config.benchmarks[k] !== base.config.benchmarks[k]} />
          ))}
        </div>
        <Pie clave="config" onGuardar={guardarConfig} />
      </section>

      <section className="glass-card p-4">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide mb-1">Pauta: tope de costo por reserva</h2>
        <p className="text-[11px] text-gray-500 mb-2">En Marketing → Ventas por contenido se marca en rojo la pieza, campaña o canal cuyo costo por reserva pase de este valor.</p>
        <div className="grid grid-cols-2 gap-2">
          <Num label="Tope por reserva (COP)" value={tope} onChange={(v) => setTope(v ?? 0)} cambiado={tope !== TOPE_COSTO_RESERVA} />
        </div>
        <Pie clave="tope_costo_reserva" onGuardar={() => guardar("tope_costo_reserva", Math.max(1, Math.round(tope || 0)), quien)} />
      </section>

      <section className="glass-card p-4">
        <h2 className="text-sm font-bold text-lime-300 uppercase tracking-wide mb-3">Rentabilidad: venta y costo por producto o servicio</h2>
        {Object.entries(productos).map(([cat, items]) => (
          <div key={cat} className="mb-4">
            <h3 className="text-xs text-gray-400 uppercase tracking-wide mb-2">{NOMBRES_CAT[cat] || cat}</h3>
            <div className="space-y-2">
              {Object.entries(items).map(([id, p]) => {
                const margen = p.venta > 0 ? Math.round(((p.venta - p.costo) / p.venta) * 100) : 0;
                const b = base.productos[cat]?.[id];
                return (
                  <div key={id} className="grid grid-cols-[1fr_96px_96px_44px] gap-2 items-end">
                    <span className="text-sm text-gray-200 pb-2.5">{p.nombre}{id === "habitacion_pareja" ? " (solo reservas antiguas)" : ""}</span>
                    <Num label="Venta" value={p.venta} onChange={(v) => setProd(cat, id, "venta", v)} cambiado={b && p.venta !== b.venta} />
                    <Num label="Costo" value={p.costo} onChange={(v) => setProd(cat, id, "costo", v)} cambiado={b && p.costo !== b.costo} />
                    <span className={`text-xs text-right pb-3 ${margen < 0 ? "text-red-400" : "text-lime-300"}`}>{margen} %</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <Pie clave="costos_productos" onGuardar={guardarProductos} />
      </section>
    </div>
  );
}

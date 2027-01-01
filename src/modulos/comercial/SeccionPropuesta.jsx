// Lo que se personaliza en la propuesta: título, celebración, recorridos a elección, qué incluye, plazo y regla de fechas.
import { Plus, Trash2 } from "lucide-react";
import { celebracionNueva, esCelebracion, opcionesNuevas, FOTO_CELEBRACION, FOTOS_RECORRIDOS, politicaCambio, incluyeTexto } from "./propuesta";

export default function SeccionPropuesta({ cot, plan, totales, nDias, soloHospedaje, onCambiar, Seccion, Miniatura, onFoto, campo, etiqueta }) {
  const prop = cot.cliente?.propuesta || {};
  const poner = (parche) => onCambiar((c) => ({ ...c, cliente: { ...c.cliente, propuesta: { ...(c.cliente?.propuesta || {}), ...parche } } }));
  const k = cot.items.findIndex(esCelebracion);
  const cel = cot.items[k];
  const ponerCel = (parche) => onCambiar((c) => ({ ...c, items: c.items.map((x, i) => (i === k ? { ...x, ...parche } : x)) }));
  const ops = prop.opciones;
  const ponerOp = (i, parche) => poner({ opciones: { ...ops, lista: ops.lista.map((o, j) => (j === i ? { ...o, ...parche } : o)) } });
  const dias = Array.from({ length: nDias }, (_, i) => i + 1);
  const Dia = ({ value, onChange }) => (
    <select className={campo} value={value} onChange={(e) => onChange(Number(e.target.value))}>{dias.map((d) => <option key={d} value={d}>Día {d}</option>)}</select>
  );
  const numero = (v) => Math.max(0, Number(v) || 0);

  return (
    <>
      {!soloHospedaje && (
        <Seccion titulo="Celebración" derecha={cel
          ? <button className="text-xs text-gray-400 hover:text-red-400 flex items-center gap-1" onClick={() => onCambiar((c) => ({ ...c, items: c.items.filter((_, i) => i !== k) }))}><Trash2 className="w-4 h-4" /> Quitar</button>
          : null}>
          {!cel ? (
            <button className="btn-secondary text-sm flex items-center gap-2" onClick={() => onCambiar((c) => ({ ...c, items: [...c.items, celebracionNueva(1)], fotos: { ...c.fotos, especial: c.fotos?.especial || FOTO_CELEBRACION } }))}><Plus className="w-4 h-4" /> Agregar cumpleaños, aniversario u otra</button>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block"><span className={etiqueta}>Título de la tarjeta</span>
                  <input className={campo} value={cel.especial?.titulo || ""} placeholder="La celebración de mamá · Noche del 3 de enero" onChange={(e) => ponerCel({ especial: { ...cel.especial, titulo: e.target.value } })} /></label>
                <label className="block"><span className={etiqueta}>Nombre en la inversión</span>
                  <input className={campo} value={cel.actividad} onChange={(e) => ponerCel({ actividad: e.target.value })} /></label>
              </div>
              <label className="block"><span className={etiqueta}>Qué trae (una línea por cada cosa)</span>
                <textarea rows={4} className={campo} value={(cel.especial?.lineas || []).join("\n")} onChange={(e) => ponerCel({ especial: { ...cel.especial, lineas: e.target.value.split("\n") } })} /></label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                <label className="block"><span className={etiqueta}>Va después del</span>{Dia({ value: cel.dia || 1, onChange: (d) => ponerCel({ dia: d }) })}</label>
                <label className="block"><span className={etiqueta}>Precio (todo el grupo)</span>
                  <input type="number" min={0} step={1000} className={campo} value={cel.precio} onChange={(e) => ponerCel({ precio: numero(e.target.value) })} /></label>
                <label className="block"><span className={etiqueta}>Costo (si lo sabes)</span>
                  <input type="number" min={0} step={1000} className={campo} value={cel.costo ?? ""} onChange={(e) => ponerCel({ costo: e.target.value === "" ? null : numero(e.target.value) })} /></label>
                {Miniatura({ refFoto: cot.fotos?.especial, etiqueta: "Foto", onClick: () => onFoto({ tipo: "especial" }) })}
              </div>
            </div>
          )}
        </Seccion>
      )}

      {!soloHospedaje && (
        <Seccion titulo="Recorridos a elección" derecha={ops
          ? <button className="text-xs text-gray-400 hover:text-red-400 flex items-center gap-1" onClick={() => poner({ opciones: null })}><Trash2 className="w-4 h-4" /> Quitar</button>
          : null}>
          {!ops ? (
            <button className="btn-secondary text-sm flex items-center gap-2" onClick={() => onCambiar((c) => ({
              ...c,
              cliente: { ...c.cliente, propuesta: { ...prop, opciones: opcionesNuevas(nDias) } },
              fotos: { ...c.fotos, opciones: c.fotos?.opciones || FOTOS_RECORRIDOS },
            }))}><Plus className="w-4 h-4" /> Dar a elegir entre recorridos</button>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block"><span className={etiqueta}>Son para el</span>{Dia({ value: ops.dia || nDias, onChange: (d) => poner({ opciones: { ...ops, dia: d } }) })}</label>
                <label className="block col-span-2 sm:col-span-3"><span className={etiqueta}>Nota</span>
                  <input className={campo} value={ops.nota || ""} onChange={(e) => poner({ opciones: { ...ops, nota: e.target.value } })} /></label>
              </div>
              {ops.lista.map((o, i) => (
                <div key={i} className="grid grid-cols-[96px_1fr] sm:grid-cols-[140px_1fr] gap-3 bg-black/20 rounded-xl p-3">
                  {Miniatura({ refFoto: cot.fotos?.opciones?.[i], etiqueta: `Opción ${i + 1}`, onClick: () => onFoto({ tipo: "opciones", i }) })}
                  <div className="space-y-2 min-w-0">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input className={campo} value={o.titulo} placeholder="Nombre" aria-label="Nombre del recorrido" onChange={(e) => ponerOp(i, { titulo: e.target.value })} />
                      <input className={campo} value={o.duracion || ""} placeholder="2 horas aprox." aria-label="Duración" onChange={(e) => ponerOp(i, { duracion: e.target.value })} />
                    </div>
                    <input className={campo} value={o.texto || ""} placeholder="Descripción corta" aria-label="Descripción" onChange={(e) => ponerOp(i, { texto: e.target.value })} />
                    {ops.lista.length > 2 && <button className="text-xs text-gray-400 hover:text-red-400" onClick={() => onCambiar((c) => ({
                      ...c,
                      cliente: { ...c.cliente, propuesta: { ...prop, opciones: { ...ops, lista: ops.lista.filter((_, j) => j !== i) } } },
                      fotos: { ...c.fotos, opciones: (c.fotos?.opciones || []).filter((_, j) => j !== i) },
                    }))}>Quitar esta opción</button>}
                  </div>
                </div>
              ))}
              <div className="flex items-end gap-3">
                <div className="w-36">{Miniatura({ refFoto: cot.fotos?.grande || cot.fotos?.tira?.[0], etiqueta: "Foto grande", onClick: () => onFoto({ tipo: "grande" }) })}</div>
                {ops.lista.length < 3 && <button className="btn-secondary text-sm flex items-center gap-2" onClick={() => poner({ opciones: { ...ops, lista: [...ops.lista, { titulo: "", duracion: "", texto: "" }] } })}><Plus className="w-4 h-4" /> Otra opción</button>}
              </div>
            </div>
          )}
        </Seccion>
      )}

      <Seccion titulo="Textos de la propuesta">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block"><span className={etiqueta}>Título de la portada</span>
            <input className={campo} value={prop.titulo || ""} placeholder={plan?.nombre || ""} onChange={(e) => poner({ titulo: e.target.value })} /></label>
          <label className="block"><span className={etiqueta}>Línea encima del título</span>
            <input className={campo} value={prop.subtitulo || ""} placeholder={plan?.subtitulo || ""} onChange={(e) => poner({ subtitulo: e.target.value })} /></label>
          <label className="block"><span className={etiqueta}>Incluye (vacío = se arma solo)</span>
            <textarea rows={4} className={campo} value={prop.incluye || ""} placeholder={soloHospedaje ? "" : incluyeTexto(cot, plan, totales)} onChange={(e) => poner({ incluye: e.target.value })} /></label>
          <label className="block"><span className={etiqueta}>No incluye</span>
            <textarea rows={4} className={campo} value={prop.no_incluye || ""} placeholder="Transporte." onChange={(e) => poner({ no_incluye: e.target.value })} /></label>
          <label className="block"><span className={etiqueta}>Plazo para confirmar (opcional)</span>
            <input type="datetime-local" className={campo} value={prop.plazo || ""} onChange={(e) => poner({ plazo: e.target.value })} /></label>
          <label className="block"><span className={etiqueta}>Cambio de fecha (vacío = según qué tan cerca esté)</span>
            <textarea rows={3} className={campo} value={prop.politica || ""} placeholder={politicaCambio(cot.llegada)} onChange={(e) => poner({ politica: e.target.value })} /></label>
        </div>
        <label className="flex items-center gap-2 mt-3 text-sm text-gray-200">
          <input type="checkbox" checked={!!prop.guia_opcional} onChange={(e) => poner({ guia_opcional: e.target.checked })} className="w-4 h-4 accent-lime-400" />
          Mostrar el guía como opcional, con el total sin guía
        </label>
      </Seccion>
    </>
  );
}

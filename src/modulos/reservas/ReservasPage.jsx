import { useState, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useReservas } from "../../compartido/contexto/ReservasContext";
import { CONFIG } from "../../configuracion/config";
import { formatCOP } from "../../compartido/utilidades/formatCOP";
import { calcularIngresos } from "../../compartido/utilidades/calcularInsumos";
import { supabase } from "../../compartido/lib/supabaseClient";
import { cargarCatalogo } from "../comercial/datos";
import { CODIGO_GUIA } from "../comercial/calculo";
import { egresosDesdeCotizacion, idEgresoAuto } from "../comercial/egresosDeCotizacion";
import PageHeader from "../../compartido/componentes/PageHeader";
import Badge from "../../compartido/componentes/Badge";
import ConfirmDialog from "../../compartido/componentes/ConfirmDialog";
import EmptyState from "../../compartido/componentes/EmptyState";
import ImportarDatos from "../../compartido/componentes/ImportarDatos";
import EditarReserva from "./EditarReserva";
import HospedajeReserva from "../hospedaje/HospedajeReserva";
import { nombreCanal } from "../../compartido/utilidades/origenReservas";
import { llamarClaudeStream } from "../marketing/agente/agenteApi";
import MargenPorArea from "./MargenPorArea";
import EgresosExcel from "./EgresosExcel";
import { AREAS, CATEGORIAS_EGRESO, CATEGORIAS_POR_AREA, areaDeEgreso, comidaDoble, cubrirConCompras, descubrir, parteDelRecibo } from "./margenPorArea";
import {
  CalendarDays,
  Calculator,
  ChevronLeft,
  ChevronRight,
  X,
  ChefHat,
  HeartHandshake,
  BedDouble,
  Trash2,
  PlusCircle,
  Eye,
  DollarSign,
  Users,
  Receipt,
  Pencil,
  Check,
  XCircle,
  Camera,
  Loader2,
  AlertTriangle,
} from "lucide-react";

const MONTHS_ES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
// Días con escapes Unicode para garantizar encoding correcto independiente del sistema
const DIAS_CAL = ["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];

const estadoMap = {
  pagado:   { variant: "ok",      label: "Pagado"   },
  anticipo: { variant: "warn",    label: "Anticipo"  },
  pendiente:{ variant: "danger",  label: "Pendiente" },
};

const OpcionesCategoria = () => AREAS.map((a) => (
  <optgroup key={a.id} label={a.nombre}>
    {CATEGORIAS_POR_AREA[a.id].map((c) => <option key={c} value={c}>{c}</option>)}
  </optgroup>
));

const emptyEgreso = {
  item: "",
  categoria: "cocina",
  tipo: "operativo",
  valor_cop: 0,
  parte_pct: 100, // qué parte del recibo es de esta reserva
  tiene_recibo: false,
  proveedor: "",
  notas: "",
};

export default function ReservasPage() {
  const { state, dispatch } = useReservas();
  const navigate = useNavigate();
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [selectedReserva, setSelectedReserva] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [editando, setEditando] = useState(false);

  // ── Egreso inline form state ──
  const [showEgresoForm, setShowEgresoForm] = useState(false);
  const [calculando, setCalculando] = useState(false);
  const [avisoCalculo, setAvisoCalculo] = useState("");
  const [nuevoEgreso, setNuevoEgreso] = useState({ ...emptyEgreso });
  const [editingEgresoId, setEditingEgresoId] = useState(null);
  const [editingEgresoData, setEditingEgresoData] = useState(null);

  // ── Scan receipt state ──
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState('');
  const fileInputRef = useRef(null);

  // Calendar
  const [year, month] = selectedMonth.split("-").map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayOfWeek = (new Date(year, month - 1, 1).getDay() + 6) % 7; // Monday first
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const blanks = Array.from({ length: firstDayOfWeek }, (_, i) => null);

  // Available months from reservas
  const availableMonths = useMemo(() => {
    const months = new Set();
    const now = new Date();
    months.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    state.reservas.forEach((r) => {
      const [y, m] = r.fecha_inicio.split("-");
      months.add(`${y}-${m}`);
    });
    return Array.from(months).sort();
  }, [state.reservas]);

  // Filter reservas for selected month
  const filteredReservas = useMemo(() => {
    return state.reservas
      .filter((r) => r.fecha_inicio.startsWith(selectedMonth))
      .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));
  }, [state.reservas, selectedMonth]);

  // Map days to reservas
  const dayReservas = useMemo(() => {
    const map = {};
    state.reservas.forEach((r) => {
      const start = new Date(r.fecha_inicio + "T12:00:00");
      const end = new Date(r.fecha_fin + "T12:00:00");
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        if (d.getFullYear() === year && d.getMonth() + 1 === month) {
          const day = d.getDate();
          if (!map[day]) map[day] = [];
          map[day].push(r);
        }
      }
    });
    return map;
  }, [state.reservas, year, month]);

  // Egresos for selected reserva
  const reservaEgresos = useMemo(() => {
    if (!selectedReserva) return [];
    const orden = (e) => AREAS.findIndex((a) => a.id === areaDeEgreso(e));
    return state.egresos.filter((e) => e.reserva_id === selectedReserva.reserva_id).sort((a, b) => orden(a) - orden(b));
  }, [state.egresos, selectedReserva]);
  const comidaRepetida = useMemo(() => comidaDoble(reservaEgresos), [reservaEgresos]);

  const dayColor = (day) => {
    const rs = dayReservas[day];
    if (!rs || rs.length === 0) return "";
    const estados = rs.map((r) => r.estado_pago);
    if (estados.includes("pendiente")) return "bg-red-500/20 border-red-500/40 text-red-300";
    if (estados.includes("anticipo")) return "bg-amber-500/20 border-amber-500/40 text-amber-300";
    return "bg-emerald-500/20 border-emerald-500/40 text-emerald-300";
  };

  const handleDelete = (reservaId) => {
    dispatch({ type: "DELETE_RESERVA", reserva_id: reservaId });
    setSelectedReserva(null);
    setConfirmDelete(null);
  };

  const prevMonth = () => {
    const d = new Date(year, month - 2, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const nextMonth = () => {
    const d = new Date(year, month, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  // ── Egreso handlers ──
  const handleAddEgreso = () => {
    const { parte_pct, ...datos } = nuevoEgreso;
    const valor = parteDelRecibo(datos.valor_cop, parte_pct);
    if (!datos.item.trim() || valor <= 0) return;
    const egreso = {
      ...datos,
      egreso_id: `eg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      reserva_id: selectedReserva.reserva_id,
      fecha: new Date().toISOString().split("T")[0],
      valor_cop: valor,
      ...(valor !== datos.valor_cop ? { total_recibo: datos.valor_cop, parte_pct } : {}),
    };
    dispatch({ type: "ADD_EGRESO", payload: egreso });
    setNuevoEgreso({ ...emptyEgreso });
    setShowEgresoForm(false);
  };

  // Egresos calculados con las actividades de la cotización (costo × personas). Se pueden editar después:
  // lo editado a mano se respeta al recalcular.
  const calcularEgresosAuto = async () => {
    setCalculando(true);
    setAvisoCalculo("");
    try {
      if (!supabase) throw new Error("Supabase no está configurado");
      const { data: cot, error } = await supabase.from("cotizaciones").select("*").eq("id", selectedReserva.cotizacion_id).single();
      if (error || !cot) throw new Error("No encontré la cotización de esta reserva.");
      const guia = (await cargarCatalogo()).find((c) => c.codigo === CODIGO_GUIA);
      const { egresos: calculados, sinCosto } = egresosDesdeCotizacion(cot, guia);
      const nuevos = new Map(calculados.map((e) => [idEgresoAuto(cot, e.clave), e]));
      const hoy = new Date().toISOString().split("T")[0];
      const previos = reservaEgresos.filter((e) => e.auto && e.cotizacion_id === cot.id);
      let agregados = 0, actualizados = 0, quitados = 0;
      for (const previo of previos) {
        if (previo.editado) { nuevos.delete(previo.egreso_id); continue; } // el usuario ya lo ajustó
        const nuevo = nuevos.get(previo.egreso_id);
        if (nuevo) { dispatch({ type: "UPDATE_EGRESO", payload: { ...previo, item: nuevo.item, categoria: nuevo.categoria, valor_cop: nuevo.valor_cop, notas: nuevo.notas } }); actualizados++; nuevos.delete(previo.egreso_id); }
        else { dispatch({ type: "DELETE_EGRESO", egreso_id: previo.egreso_id }); quitados++; }
      }
      for (const [id, e] of nuevos) {
        dispatch({ type: "ADD_EGRESO", payload: { egreso_id: id, reserva_id: selectedReserva.reserva_id, fecha: hoy, item: e.item, categoria: e.categoria, tipo: e.tipo, valor_cop: e.valor_cop, tiene_recibo: false, proveedor: "", notas: e.notas, auto: true, cotizacion_id: cot.id } });
        agregados++;
      }
      setAvisoCalculo(
        `${agregados} egresos nuevos, ${actualizados} actualizados${quitados ? `, ${quitados} quitados` : ""}.` +
        (sinCosto.length ? ` Sin costo en el catálogo (agrégalos a mano): ${sinCosto.join(", ")}.` : "") +
        " Revísalos y ajusta con lo realmente pagado."
      );
    } catch (e) {
      setAvisoCalculo(e.message);
    } finally {
      setCalculando(false);
    }
  };

  const startEditEgreso = (egreso) => {
    setEditingEgresoId(egreso.egreso_id);
    setEditingEgresoData({ ...egreso });
  };

  const cancelEditEgreso = () => {
    setEditingEgresoId(null);
    setEditingEgresoData(null);
  };

  const saveEditEgreso = () => {
    if (!editingEgresoData) return;
    dispatch({
      type: "UPDATE_EGRESO",
      payload: {
        ...editingEgresoData,
        valor_cop: parseInt(editingEgresoData.valor_cop) || 0,
        ...(editingEgresoData.auto ? { editado: true } : {}),
        ...(editingEgresoData.cubierto && parseInt(editingEgresoData.valor_cop) > 0 ? { cubierto: false } : {}), // le puso lo pagado a mano
      },
    });
    setEditingEgresoId(null);
    setEditingEgresoData(null);
  };

  // ── Scan receipt helpers ──
  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleScanRecibo = async (file) => {
    if (!file) return;
    setScanLoading(true);
    setScanError('');

    try {
      const base64 = await fileToBase64(file);
      const mediaType = (file.type && file.type.startsWith('image/')) ? file.type : 'image/jpeg';

      const data = await llamarClaudeStream(undefined, {
        max_tokens: 1024,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data: base64 },
            },
            {
              type: 'text',
              text: `Analiza este recibo o factura de compra colombiano y extrae los datos. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código.

Si la imagen ES legible devuelve:
{"legible":true,"fecha":"YYYY-MM-DD","monto":número_entero_sin_puntos,"categoria":"cocina"|"desayuno"|"cena"|"bebida"|"evento"|"transporte"|"guía"|"alojamiento"|"mantenimiento"|"insumos"|"otro","descripcion":"descripción breve del gasto","proveedor":"nombre del establecimiento o proveedor"}

Si la imagen NO es legible (borrosa, mal iluminada, cortada, o no es un recibo) devuelve:
{"legible":false,"error":"descripción específica del problema"}`,
            },
          ],
        }],
      });
      const rawText = data.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('Respuesta inesperada del modelo');

      const parsed = JSON.parse(jsonMatch[0]);

      if (!parsed.legible) {
        setScanError(parsed.error || 'La imagen no es legible. Toma otra foto con mejor iluminación y enfoque.');
        return;
      }

      setNuevoEgreso({
        item: parsed.descripcion || '',
        categoria: CATEGORIAS_EGRESO.includes(parsed.categoria) ? parsed.categoria : 'otro',
        tipo: 'operativo',
        parte_pct: 100,
        valor_cop: Number.isFinite(parsed.monto) ? Math.round(parsed.monto) : 0,
        tiene_recibo: true,
        proveedor: parsed.proveedor || '',
        notas: parsed.fecha ? `Fecha recibo: ${parsed.fecha}` : '',
      });
      setShowEgresoForm(true);

    } catch (err) {
      setScanError(err.message || 'Error al procesar la imagen. Intenta de nuevo.');
    } finally {
      setScanLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Inline field helpers
  const numFocusSelect = (e) => e.target.select();

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader
        title="Reservas"
        subtitle={`${filteredReservas.length} reserva${filteredReservas.length !== 1 ? "s" : ""} en ${MONTHS_ES[month - 1]} ${year}`}
        action={
          <button onClick={() => navigate("/cotizaciones?nueva=1")} className="btn-primary flex items-center gap-2 text-sm">
            <PlusCircle className="w-4 h-4" />
            Nueva cotización
          </button>
        }
      />

      {/* ── Import CSV Panel ──────────────────── */}
      <ImportarDatos />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* ── Calendar + List ────────────────── */}
        <div className="xl:col-span-2 space-y-6">
          {/* Month Nav + Calendar */}
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-6">
              <button onClick={prevMonth} className="btn-ghost p-2">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-3">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-gray-800/60 border-gray-700/50 rounded-lg text-sm px-3 py-1.5 focus:ring-emerald-500/50"
                >
                  {availableMonths.map((m) => {
                    const [y, mo] = m.split("-").map(Number);
                    return <option key={m} value={m}>{MONTHS_ES[mo - 1]} {y}</option>;
                  })}
                </select>
              </div>
              <button onClick={nextMonth} className="btn-ghost p-2">
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Day headers */}
            <div className="grid grid-cols-7 gap-1 mb-2">
              {DIAS_CAL.map((d) => (
                <div key={d} className="text-center text-[10px] text-gray-500 font-medium uppercase tracking-wider py-1">{d}</div>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7 gap-1">
              {blanks.map((_, i) => <div key={`b-${i}`} />)}
              {days.map((day) => {
                const hasReserva = dayReservas[day]?.length > 0;
                const color = dayColor(day);
                return (
                  <button
                    key={day}
                    onClick={() => {
                      if (hasReserva) setSelectedReserva(dayReservas[day][0]);
                    }}
                    className={`aspect-square rounded-lg border text-sm font-medium transition-all duration-150
                      ${hasReserva
                        ? `${color} cursor-pointer hover:scale-105`
                        : "border-gray-800/30 text-gray-600 hover:bg-gray-800/30"
                      }
                      ${day === new Date().getDate() && month === new Date().getMonth() + 1 && year === new Date().getFullYear()
                        ? "ring-1 ring-emerald-500/50"
                        : ""
                      }
                    `}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 mt-4 text-[10px] text-gray-500">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500/60" /> Pagado</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500/60" /> Anticipo</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500/60" /> Pendiente</span>
            </div>
          </div>

          {/* Reservas Table */}
          <div className="glass-card overflow-hidden">
            {filteredReservas.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="Sin reservas"
                message={`No hay reservas para ${MONTHS_ES[month - 1]} ${year}`}
                action={{ label: "Nueva cotización", onClick: () => navigate("/cotizaciones?nueva=1") }}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-dark min-w-[480px]">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Fechas</th>
                      <th>Plan</th>
                      <th>Personas</th>
                      <th>Ingresos</th>
                      <th>Estado</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReservas.map((r) => {
                      const isHist = r.es_historico;
                      const totalDisplay = isHist
                        ? r.ingreso_total
                        : calcularIngresos(r, CONFIG).total;
                      const est = estadoMap[r.estado_pago];
                      return (
                        <tr
                          key={r.reserva_id}
                          className={`cursor-pointer ${selectedReserva?.reserva_id === r.reserva_id ? "bg-emerald-500/5" : ""}`}
                          onClick={() => setSelectedReserva(r)}
                        >
                          <td>
                            <code className={`text-xs font-mono ${isHist ? "text-violet-400" : "text-emerald-400"}`}>{r.reserva_id}</code>
                          </td>
                          <td className="text-xs text-gray-400 whitespace-nowrap">
                            {r.fecha_inicio} → {r.fecha_fin}
                          </td>
                          <td>
                            <div className="flex items-center gap-1">
                              <Badge variant="info">{r.plan === "noche_desayuno" ? "Noche con desayuno" : r.plan}</Badge>
                              {isHist && <Badge variant="pending">CSV</Badge>}
                            </div>
                          </td>
                          <td className="text-center">{r.total_personas}</td>
                          <td className="text-right font-mono text-sm">{formatCOP(totalDisplay, { short: true })}</td>
                          <td><Badge variant={est.variant}>{est.label}</Badge></td>
                          <td>
                            <button
                              onClick={(e) => { e.stopPropagation(); setSelectedReserva(r); }}
                              className="text-gray-500 hover:text-gray-300 p-1"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* ── Detail Panel ───────────────────── */}
        <div className="xl:col-span-1">
          {selectedReserva ? (
            <div className="glass-card p-5 sm:p-6 lg:sticky lg:top-6 animate-slide-in-right space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">{selectedReserva.cliente}</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <code className={`text-xs font-mono ${selectedReserva.es_historico ? "text-violet-400/70" : "text-emerald-400/70"}`}>{selectedReserva.reserva_id}</code>
                    {selectedReserva.es_historico && <Badge variant="pending">Histórico</Badge>}
                  </div>
                </div>
                <button onClick={() => setSelectedReserva(null)} className="text-gray-500 hover:text-gray-300">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Info */}
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Fechas</span>
                  <span className="text-gray-300">{selectedReserva.fecha_inicio} → {selectedReserva.fecha_fin}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Plan</span>
                  <Badge variant="info">{selectedReserva.plan === "noche_desayuno" ? "Noche con desayuno" : selectedReserva.plan}</Badge>
                </div>
                {(selectedReserva.n_hamburguesa > 0 || selectedReserva.n_pechuga > 0) && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Cenas</span>
                    <span className="text-gray-300">{selectedReserva.n_hamburguesa || 0} hamburguesa · {selectedReserva.n_pechuga || 0} pechuga</span>
                  </div>
                )}
                {selectedReserva.canal && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Canal</span>
                    <span className="text-gray-300">{nombreCanal(selectedReserva.canal)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-gray-500">Personas</span>
                  <span className="text-gray-300 flex items-center gap-1">
                    <Users className="w-3 h-3" /> {selectedReserva.total_personas}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Estado</span>
                  <Badge variant={estadoMap[selectedReserva.estado_pago].variant}>
                    {estadoMap[selectedReserva.estado_pago].label}
                  </Badge>
                </div>
                {selectedReserva.estado_pago !== "pagado" && !selectedReserva.es_historico && (
                  <button
                    onClick={() => {
                      const ing = calcularIngresos(selectedReserva, CONFIG);
                      const r = { ...selectedReserva, estado_pago: "pagado", anticipo_cop: ing.total, saldo_cop: 0 };
                      dispatch({ type: "UPDATE_RESERVA", payload: r });
                      setSelectedReserva(r);
                    }}
                    className="w-full text-sm font-semibold py-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  >
                    Marcar como pagado
                  </button>
                )}
                {selectedReserva.cuenta_pago && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Cuenta pago</span>
                    <span className="text-gray-300 capitalize">{selectedReserva.cuenta_pago}</span>
                  </div>
                )}
              </div>

              {/* Habitaciones, personas en cada una y lista de entrega */}
              <HospedajeReserva key={selectedReserva.reserva_id} reserva={selectedReserva}
                onCambiar={(r) => { dispatch({ type: "UPDATE_RESERVA", payload: r }); setSelectedReserva(r); }} />

              {/* Ingresos — different display for historical vs regular */}
              {selectedReserva.es_historico ? (
                <div className="border-t border-gray-800/50 pt-4 space-y-2">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Productos vendidos</p>
                  {selectedReserva.lineas_negocio?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-2">
                      {selectedReserva.lineas_negocio.map((ln) => (
                        <span key={ln} className="text-[10px] bg-violet-500/15 text-violet-400 px-1.5 py-0.5 rounded">{ln}</span>
                      ))}
                    </div>
                  )}
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {(selectedReserva.productos || []).map((p, i) => (
                      <div key={i} className="flex justify-between text-sm">
                        <span className="text-gray-400 truncate mr-2">{p.unidades}× {p.nombre}</span>
                        <span className="text-gray-200 whitespace-nowrap">{formatCOP(p.subtotal)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between text-sm font-bold border-t border-gray-800/50 pt-2">
                    <span className="text-white">Total</span>
                    <span className="text-violet-400">{formatCOP(selectedReserva.ingreso_total)}</span>
                  </div>
                </div>
              ) : (
                (() => {
                  const ing = calcularIngresos(selectedReserva, CONFIG);
                  return (
                    <div className="border-t border-gray-800/50 pt-4 space-y-2">
                      <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Desglose de ingresos</p>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-400">Experiencias</span>
                        <span className="text-gray-200">{formatCOP(ing.experiencias)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-400">Alimentación</span>
                        <span className="text-gray-200">{formatCOP(ing.alimentacion)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-400">Alojamiento</span>
                        <span className="text-gray-200">{formatCOP(ing.alojamiento)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-400">Guía</span>
                        <span className="text-gray-200">{formatCOP(ing.guia)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-bold border-t border-gray-800/50 pt-2">
                        <span className="text-white">Total</span>
                        <span className="text-emerald-400">{formatCOP(ing.total)}</span>
                      </div>
                    </div>
                  );
                })()
              )}

              {/* Pago */}
              <div className="border-t border-gray-800/50 pt-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400 flex items-center gap-1"><DollarSign className="w-3 h-3" /> Anticipo</span>
                  <span className="text-emerald-400">{formatCOP(selectedReserva.anticipo_cop)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Saldo</span>
                  <span className="text-amber-400">{formatCOP(selectedReserva.saldo_cop)}</span>
                </div>
              </div>

              {/* ── EGRESOS DE ESTA RESERVA ─────────── */}
              <div className="border-t border-gray-800/50 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5" />
                    Egresos de esta reserva
                  </p>
                  <span className="text-xs font-mono text-amber-400">
                    {formatCOP(reservaEgresos.reduce((s, e) => s + (e.valor_cop || 0), 0))}
                  </span>
                </div>

                {reservaEgresos.length > 0 ? (
                  <div className="max-h-72 overflow-y-auto space-y-1.5">
                    {reservaEgresos.map((eg, i) => (
                      <div key={eg.egreso_id}>
                        {(i === 0 || areaDeEgreso(reservaEgresos[i - 1]) !== areaDeEgreso(eg)) && (
                          <p className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold pt-1.5 pb-0.5">
                            {AREAS.find((a) => a.id === areaDeEgreso(eg)).nombre}
                          </p>
                        )}
                        {editingEgresoId === eg.egreso_id ? (
                          /* ── Inline Edit Form ── */
                          <div className="bg-sky-500/5 border border-sky-500/20 rounded-lg p-3 space-y-2 animate-fade-in">
                            <input
                              type="text"
                              value={editingEgresoData.item}
                              onChange={(e) => setEditingEgresoData((d) => ({ ...d, item: e.target.value }))}
                              className="text-xs py-1.5 px-2"
                              placeholder="Ítem"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                value={editingEgresoData.categoria}
                                onChange={(e) => setEditingEgresoData((d) => ({ ...d, categoria: e.target.value }))}
                                className="text-xs py-1.5 px-2"
                              >
                                <OpcionesCategoria />
                              </select>
                              <select
                                value={editingEgresoData.tipo}
                                onChange={(e) => setEditingEgresoData((d) => ({ ...d, tipo: e.target.value }))}
                                className="text-xs py-1.5 px-2"
                              >
                                <option value="operativo">Operativo</option>
                                <option value="extraordinario">Extraordinario</option>
                              </select>
                            </div>
                            <input
                              type="number"
                              value={editingEgresoData.valor_cop}
                              onFocus={numFocusSelect}
                              onChange={(e) => setEditingEgresoData((d) => ({ ...d, valor_cop: parseInt(e.target.value) || 0 }))}
                              className="text-xs py-1.5 px-2"
                              placeholder="Valor COP"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={editingEgresoData.proveedor}
                                onChange={(e) => setEditingEgresoData((d) => ({ ...d, proveedor: e.target.value }))}
                                className="text-xs py-1.5 px-2"
                                placeholder="Proveedor"
                              />
                              <label className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={editingEgresoData.tiene_recibo}
                                  onChange={(e) => setEditingEgresoData((d) => ({ ...d, tiene_recibo: e.target.checked }))}
                                  className="rounded border-gray-600 bg-gray-800 text-emerald-500 focus:ring-emerald-500/30"
                                />
                                Recibo
                              </label>
                            </div>
                            <input
                              type="text"
                              value={editingEgresoData.notas}
                              onChange={(e) => setEditingEgresoData((d) => ({ ...d, notas: e.target.value }))}
                              className="text-xs py-1.5 px-2"
                              placeholder="Notas"
                            />
                            <div className="flex gap-2">
                              <button type="button" onClick={saveEditEgreso} className="flex-1 bg-emerald-500/20 text-emerald-400 text-xs py-1.5 rounded-lg hover:bg-emerald-500/30 flex items-center justify-center gap-1 transition-colors">
                                <Check className="w-3 h-3" /> Guardar
                              </button>
                              <button type="button" onClick={cancelEditEgreso} className="flex-1 bg-gray-700/50 text-gray-400 text-xs py-1.5 rounded-lg hover:bg-gray-700/70 flex items-center justify-center gap-1 transition-colors">
                                <XCircle className="w-3 h-3" /> Cancelar
                              </button>
                            </div>
                          </div>
                        ) : (
                          /* ── Display Row ── */
                          <div className="flex items-center justify-between text-sm group">
                            <div className="flex-1 min-w-0">
                              <span className="text-gray-400 truncate block">{eg.item}</span>
                              <span className="text-[10px] text-gray-600">
                                {eg.categoria} · {eg.tipo}
                                {eg.tiene_recibo && " · ✓ recibo"}
                                {eg.total_recibo > 0 && ` · parte de ${formatCOP(eg.total_recibo)}`}
                                {eg.cubierto && " · ya está en las compras"}
                              </span>
                              {eg.cubierto && (
                                <button type="button" onClick={() => dispatch({ type: "UPDATE_EGRESO", payload: descubrir(eg) })} className="text-[11px] text-sky-400 py-1 block">
                                  Volver a sumar {formatCOP(eg.valor_calculado)}
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <span className="text-gray-200 font-mono text-xs">{formatCOP(eg.valor_cop)}</span>
                              <button
                                type="button"
                                onClick={() => startEditEgreso(eg)}
                                className="sm:opacity-0 sm:group-hover:opacity-100 text-gray-500 hover:text-sky-400 p-0.5 transition-all"
                                title="Editar"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-600 italic">Sin egresos registrados</p>
                )}

                {comidaRepetida.length > 0 && (
                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 space-y-1.5">
                    <p className="text-[11px] text-amber-300 leading-snug">
                      Ya registraste compras de comida. Si estas comidas se hicieron con esas compras, quítales el costo calculado para no sumarlas dos veces. Las que le pagaste a un proveedor, déjalas.
                    </p>
                    {comidaRepetida.map((eg) => (
                      <div key={eg.egreso_id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-gray-300 min-w-0">{eg.item} · {formatCOP(eg.valor_cop)}</span>
                        <button type="button" onClick={() => dispatch({ type: "UPDATE_EGRESO", payload: cubrirConCompras(eg) })}
                          className="flex-shrink-0 text-[11px] text-amber-300 border border-amber-500/30 rounded-lg px-2 py-1.5">
                          Ya está en las compras
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Hidden file input for receipt scanning */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleScanRecibo(e.target.files?.[0])}
                />

                {/* Add egreso form */}
                {selectedReserva.cotizacion_id && !selectedReserva.es_historico && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={calcularEgresosAuto}
                      disabled={calculando}
                      className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-lime-300 py-2.5 rounded-lg bg-lime-400/10 border border-lime-400/30 hover:bg-lime-400/15 disabled:opacity-50"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      {calculando ? "Calculando…" : reservaEgresos.some((e) => e.auto) ? "Recalcular desde la cotización" : "Calcular egresos desde la cotización"}
                    </button>
                    {avisoCalculo && <p className="text-[11px] text-gray-400 leading-snug">{avisoCalculo}</p>}
                  </div>
                )}
                <EgresosExcel key={`excel-${selectedReserva.reserva_id}`} reserva={selectedReserva} egresos={reservaEgresos} dispatch={dispatch} />
                {showEgresoForm ? (
                  <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-3 space-y-2 animate-fade-in">
                    <input
                      type="text"
                      value={nuevoEgreso.item}
                      onChange={(e) => setNuevoEgreso((d) => ({ ...d, item: e.target.value }))}
                      className="text-xs py-1.5 px-2"
                      placeholder="Nombre del ítem"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={nuevoEgreso.categoria}
                        onChange={(e) => setNuevoEgreso((d) => ({ ...d, categoria: e.target.value }))}
                        className="text-xs py-1.5 px-2"
                      >
                        <OpcionesCategoria />
                      </select>
                      <select
                        value={nuevoEgreso.tipo}
                        onChange={(e) => setNuevoEgreso((d) => ({ ...d, tipo: e.target.value }))}
                        className="text-xs py-1.5 px-2"
                      >
                        <option value="operativo">Operativo</option>
                        <option value="extraordinario">Extraordinario</option>
                      </select>
                    </div>
                    <input
                      type="number"
                      value={nuevoEgreso.valor_cop}
                      onFocus={numFocusSelect}
                      onChange={(e) => setNuevoEgreso((d) => ({ ...d, valor_cop: parseInt(e.target.value) || 0 }))}
                      className="text-xs py-1.5 px-2"
                      placeholder="Valor COP"
                    />
                    <label className="flex items-center justify-between gap-2 text-xs text-gray-400">
                      <span>¿Qué parte es de esta reserva? (%)</span>
                      <input type="number" inputMode="decimal" min="0" max="100" value={nuevoEgreso.parte_pct} onFocus={numFocusSelect}
                        onChange={(e) => setNuevoEgreso((d) => ({ ...d, parte_pct: e.target.value }))} className="text-xs py-1.5 px-2 !w-20 text-right" />
                    </label>
                    {Number(nuevoEgreso.parte_pct) !== 100 && nuevoEgreso.valor_cop > 0 && (
                      <p className="text-[11px] text-emerald-400">Se cargan {formatCOP(parteDelRecibo(nuevoEgreso.valor_cop, nuevoEgreso.parte_pct))} a la reserva.</p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={nuevoEgreso.proveedor}
                        onChange={(e) => setNuevoEgreso((d) => ({ ...d, proveedor: e.target.value }))}
                        className="text-xs py-1.5 px-2"
                        placeholder="Proveedor"
                      />
                      <label className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={nuevoEgreso.tiene_recibo}
                          onChange={(e) => setNuevoEgreso((d) => ({ ...d, tiene_recibo: e.target.checked }))}
                          className="rounded border-gray-600 bg-gray-800 text-emerald-500 focus:ring-emerald-500/30"
                        />
                        Recibo
                      </label>
                    </div>
                    <input
                      type="text"
                      value={nuevoEgreso.notas}
                      onChange={(e) => setNuevoEgreso((d) => ({ ...d, notas: e.target.value }))}
                      className="text-xs py-1.5 px-2"
                      placeholder="Notas"
                    />
                    <div className="flex gap-2">
                      <button type="button" onClick={handleAddEgreso} className="flex-1 bg-emerald-500/20 text-emerald-400 text-xs py-1.5 rounded-lg hover:bg-emerald-500/30 flex items-center justify-center gap-1 transition-colors">
                        <Check className="w-3 h-3" /> Guardar
                      </button>
                      <button type="button" onClick={() => { setShowEgresoForm(false); setNuevoEgreso({ ...emptyEgreso }); setScanError(''); }} className="flex-1 bg-gray-700/50 text-gray-400 text-xs py-1.5 rounded-lg hover:bg-gray-700/70 flex items-center justify-center gap-1 transition-colors">
                        <XCircle className="w-3 h-3" /> Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {scanError && (
                      <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 animate-fade-in">
                        <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                        <p className="text-xs text-red-300 leading-relaxed">{scanError}</p>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => { setScanError(''); setShowEgresoForm(true); }}
                        className="flex items-center justify-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 py-2 border border-dashed border-emerald-500/30 rounded-lg hover:bg-emerald-500/5 transition-all"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Manual
                      </button>
                      <button
                        type="button"
                        disabled={scanLoading}
                        onClick={() => { setScanError(''); fileInputRef.current?.click(); }}
                        className="flex items-center justify-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 py-2 border border-dashed border-sky-500/30 rounded-lg hover:bg-sky-500/5 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {scanLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                        {scanLoading ? 'Analizando…' : 'Escanear recibo'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <MargenPorArea key={`margen-${selectedReserva.reserva_id}`} reserva={selectedReserva} egresos={reservaEgresos}
                onCambiar={(r) => { dispatch({ type: "UPDATE_RESERVA", payload: r }); setSelectedReserva(r); }} />

              {/* Notas */}
              {selectedReserva.notas && (
                <div className="border-t border-gray-800/50 pt-4">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Notas</p>
                  <p className="text-sm text-gray-400 italic">{selectedReserva.notas}</p>
                </div>
              )}

              {/* Actions */}
              <div className="border-t border-gray-800/50 pt-4 space-y-2">
                <button
                  onClick={() => setEditando(true)}
                  className="btn-secondary w-full flex items-center justify-center gap-2 text-sm"
                >
                  <Pencil className="w-4 h-4" />
                  Editar
                </button>
                <button
                  onClick={() => navigate(`/postvisita?reserva_id=${selectedReserva.reserva_id}`)}
                  className="btn-secondary w-full flex items-center justify-center gap-2 text-sm"
                >
                  <HeartHandshake className="w-4 h-4" />
                  Postvisita
                </button>
                <button
                  onClick={() => navigate(`/cocina?reserva_id=${selectedReserva.reserva_id}`)}
                  className="btn-secondary w-full flex items-center justify-center gap-2 text-sm"
                >
                  <ChefHat className="w-4 h-4" />
                  Ver Cocina
                </button>
                <button
                  onClick={() => navigate(`/hospedaje?reserva_id=${selectedReserva.reserva_id}`)}
                  className="btn-secondary w-full flex items-center justify-center gap-2 text-sm"
                >
                  <BedDouble className="w-4 h-4" />
                  Ver Hospedaje
                </button>
                <button
                  onClick={() => setConfirmDelete(selectedReserva.reserva_id)}
                  className="btn-danger w-full flex items-center justify-center gap-2 text-sm"
                >
                  <Trash2 className="w-4 h-4" />
                  Eliminar
                </button>
              </div>
            </div>
          ) : (
            <div className="glass-card p-8 text-center sticky top-6">
              <CalendarDays className="w-10 h-10 text-gray-700 mx-auto mb-3" />
              <p className="text-gray-600 text-sm">Selecciona una reserva del calendario o la tabla</p>
            </div>
          )}
        </div>
      </div>

      {editando && selectedReserva && (
        <EditarReserva reserva={selectedReserva} onCerrar={() => setEditando(false)}
          onGuardar={(r) => { dispatch({ type: "UPDATE_RESERVA", payload: r }); setSelectedReserva(r); setEditando(false); }} />
      )}

      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => handleDelete(confirmDelete)}
        title="Eliminar reserva"
        message={`¿Seguro que deseas eliminar la reserva ${confirmDelete}? Esta acción también eliminará todos los egresos asociados.`}
      />
    </div>
  );
}

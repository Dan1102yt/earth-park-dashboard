// Calcula los egresos de una reserva a partir de las actividades de su cotización (costo de cada actividad × personas que pagan).
// Función pura: el usuario puede editar después cada egreso con los valores reales.
import { personasQuePagan } from "./calculo";

const n = (v) => Math.max(0, Math.round(Number(v) || 0));

export function categoriaDeActividad(nombre = "") {
  const t = nombre.toLowerCase();
  if (/desayuno/.test(t)) return "desayuno";
  if (/cena/.test(t)) return "cena";
  if (/almuerzo|refrigerio|postre|comida/.test(t)) return "cocina";
  if (/lancha|transporte|traslado/.test(t)) return "transporte";
  if (/gu[ií]a/.test(t)) return "guía";
  return "evento";
}

/**
 * @returns {{ egresos: object[], sinCosto: string[] }}
 *   egresos: [{ clave, item, categoria, tipo, valor_cop, notas }]
 *   sinCosto: actividades sin costo en el catálogo (no se pueden calcular)
 */
export function egresosDesdeCotizacion(cot, guia = null) {
  const pagan = personasQuePagan(cot);
  const egresos = [];
  const sinCosto = [];
  const agrupadas = {};
  const usadas = {};
  const claveUnica = (base) => { usadas[base] = (usadas[base] || 0) + 1; return usadas[base] > 1 ? `${base}-${usadas[base]}` : base; };

  for (const it of cot.items || []) {
    if (it.costo == null) { sinCosto.push(it.actividad); continue; }
    if (it.unidad === "habitacion_noche") {
      const noches = Math.max(1, n(it.noches) || 1);
      egresos.push({
        clave: claveUnica(`${it.codigo}-h`),
        item: it.actividad,
        categoria: "alojamiento",
        tipo: "operativo",
        valor_cop: n(it.costo) * noches,
        notas: `${noches} ${noches === 1 ? "noche" : "noches"} × ${n(it.costo).toLocaleString("es-CO")} (de la cotización)`,
      });
      continue;
    }
    const grupo = it.unidad === "grupo_dia";
    const valor = grupo ? n(it.costo) : n(it.costo) * pagan;
    if (it.unidad === "persona_dia") {
      const g = (agrupadas[it.codigo] ||= { codigo: it.codigo, actividad: it.actividad, dias: 0, valor: 0, costo: n(it.costo) });
      g.dias += 1; g.valor += valor;
      continue;
    }
    egresos.push({
      clave: claveUnica(`${it.codigo}-d${it.dia || 1}`),
      item: it.actividad,
      categoria: categoriaDeActividad(it.actividad),
      tipo: "operativo",
      valor_cop: valor,
      notas: grupo ? "Costo por grupo (de la cotización)" : `${pagan} personas × $${n(it.costo).toLocaleString("es-CO")} (de la cotización)`,
    });
  }
  for (const g of Object.values(agrupadas)) {
    egresos.push({
      clave: claveUnica(`${g.codigo}-x`),
      item: `${g.actividad} (${g.dias} ${g.dias === 1 ? "día" : "días"})`,
      categoria: categoriaDeActividad(g.actividad),
      tipo: "operativo",
      valor_cop: g.valor,
      notas: `${pagan} personas × $${g.costo.toLocaleString("es-CO")} × ${g.dias} (de la cotización)`,
    });
  }
  if (cot.incluir_guia && guia) {
    const dias = n(cot.dias_guia) || 1;
    egresos.push({
      clave: "guia",
      item: `Guía (${dias} ${dias === 1 ? "día" : "días"})`,
      categoria: "guía",
      tipo: "operativo",
      valor_cop: n(guia.costo ?? guia.precio) * dias,
      notas: "Costo del guía (de la cotización)",
    });
  }
  return { egresos: egresos.filter((e) => e.valor_cop > 0), sinCosto };
}

/** Id estable de cada egreso automático: recalcular no duplica. */
export const idEgresoAuto = (cot, clave) => `eg-cot${cot.numero}-${clave}`;

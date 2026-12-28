import { describe, it, expect } from "vitest";
import {
  hoyColombia, accionesDe, pendientesPostvisita, nombrePestaña, planDePestaña, telefonoDe, enlaceWa, faltantes,
  mensajeAgradecimiento, mensajeRecordatorio, mensajeRegreso, preguntasEncuesta, experienciasDeCotizacion, resultadosReserva, claveAnonima,
} from "../src/modulos/postvisita/calculo";
import { parsearPestaña, PLANES } from "../src/modulos/encuestas/calculo";

const reserva = { reserva_id: "COT1_20270115", cliente: "Familia Pérez", plan: "2D1N", fecha_inicio: "2027-01-15", fecha_fin: "2027-01-16", total_personas: 4 };
const estado = (acciones, id) => acciones.find((a) => a.id === id).estado;

describe("fechas de cada acción (desde fecha_fin, hora de Colombia)", () => {
  it("hoy en Colombia: a las 11 p. m. del 15 en Bogotá ya son las 4 a. m. del 16 en UTC", () => {
    expect(hoyColombia(new Date("2027-01-16T04:00:00Z"))).toBe("2027-01-15");
  });
  it("día +1: encuesta, agradecimiento e informe; el regreso es más adelante", () => {
    const a = accionesDe(reserva, "2027-01-17");
    expect(estado(a, "encuesta")).toBe("hoy");
    expect(estado(a, "agradecimiento")).toBe("hoy");
    expect(estado(a, "informe")).toBe("hoy");
    expect(estado(a, "regreso")).toBe("futura");
    expect(a.find((x) => x.id === "regreso").fecha).toBe("2027-02-15");
  });
  it("el informe vale del día +1 al +3; después queda atrasado", () => {
    expect(estado(accionesDe(reserva, "2027-01-19"), "informe")).toBe("hoy");
    expect(estado(accionesDe(reserva, "2027-01-20"), "informe")).toBe("vencida");
  });
  it("recordatorio el día +3 solo si hay encuesta y faltan respuestas", () => {
    const conEncuesta = { ...reserva, postvisita: { encuesta: { url: "https://x" } } };
    expect(estado(accionesDe(conEncuesta, "2027-01-19", { respuestas: 2 }), "recordatorio")).toBe("hoy");
    expect(estado(accionesDe(conEncuesta, "2027-01-19", { respuestas: 4 }), "recordatorio")).toBe("no_aplica");
    expect(estado(accionesDe(reserva, "2027-01-19"), "recordatorio")).toBe("no_aplica");
  });
  it("llamar solo si alguien calificó 6 o menos, antes de 48 horas", () => {
    const bajas = [{ clave: "p1" }];
    expect(estado(accionesDe(reserva, "2027-01-18", { bajas }), "llamar")).toBe("hoy");
    expect(estado(accionesDe(reserva, "2027-01-19", { bajas }), "llamar")).toBe("vencida");
    expect(estado(accionesDe({ ...reserva, postvisita: { llamados: { p1: "2027-01-17" } } }, "2027-01-19", { bajas }), "llamar")).toBe("hecha");
  });
  it("oferta de regreso del día +30 al +60", () => {
    expect(estado(accionesDe(reserva, "2027-02-15"), "regreso")).toBe("hoy");
    expect(estado(accionesDe(reserva, "2027-03-17"), "regreso")).toBe("hoy");
    expect(estado(accionesDe({ ...reserva, postvisita: { enviados: { regreso: "2027-02-20" } } }, "2027-02-25"), "regreso")).toBe("hecha");
  });
  it("lista: solo los últimos 60 días y primero lo de hoy", () => {
    const vieja = { ...reserva, reserva_id: "V", fecha_inicio: "2026-10-01", fecha_fin: "2026-10-02" };
    const futura = { ...reserva, reserva_id: "F", fecha_inicio: "2027-02-01", fecha_fin: "2027-02-02" };
    const hace10 = { ...reserva, reserva_id: "D10", fecha_inicio: "2027-01-06", fecha_fin: "2027-01-07" };
    const l = pendientesPostvisita([vieja, futura, hace10, reserva], "2027-01-17");
    expect(l.map((x) => x.reserva.reserva_id)).toEqual(["COT1_20270115", "D10"]);
  });
});

describe("nombre de la pestaña", () => {
  it("formato <Plan> – <cliente> <día mes> y lo reconoce el parser", () => {
    const n = nombrePestaña(reserva);
    expect(n).toBe("2D1N – Familia Pérez 15 ene");
    expect(planDePestaña(n)).toBe("2D1N");
    expect(planDePestaña(nombrePestaña({ ...reserva, plan: "noche_desayuno" }))).toBe("noche_desayuno");
    expect(planDePestaña(nombrePestaña({ ...reserva, plan: "visita" }))).toBe("pasadia");
  });
  it("sin signos prohibidos, único y de máximo 100 caracteres", () => {
    expect(nombrePestaña({ ...reserva, cliente: "Club [A/B]: *Viajeros*?" })).not.toMatch(/[[\]*?/\\:]/);
    expect(nombrePestaña(reserva, ["2D1N – Familia Pérez 15 ene"])).toBe("2D1N – Familia Pérez 15 ene (2)");
    expect(nombrePestaña({ ...reserva, cliente: "X".repeat(300) }).length).toBeLessThanOrEqual(100);
  });
  it("Noche con desayuno es un plan de Encuestas", () => {
    expect(PLANES.some((p) => p.id === "noche_desayuno")).toBe(true);
  });
});

describe("mensajes", () => {
  it("agradecimiento: llena lo que hay y quita lo opcional vacío", () => {
    const t = mensajeAgradecimiento({ grupo: "Familia Pérez", fecha: "viernes 15 de enero", experiencia: "el plan Conoce y descansa", personas: 4, drive: "https://drive/x", encuesta: "https://forms/x", resena: "https://g.page/r" });
    expect(t).toContain("Querido(s) Familia Pérez:");
    expect(t).toContain("Un reconocimiento especial a cada una de las 4 personas que nos acompañaron.");
    expect(t).not.toContain("🌱");
    expect(t).toContain("⭐ 3. Reseña en Google Maps: https://g.page/r");
    expect(t).not.toContain("Instagram: [enlace]");
    expect(faltantes(t)).toEqual([]);
    expect(t).not.toMatch(/\n{3,}/);
  });
  it("agradecimiento con organizador, líder y símbolo", () => {
    const t = mensajeAgradecimiento({ grupo: "Bomberos", organizador: "Ana", organizador_hizo: "organizar el viaje", lider: "Luis", lider_hizo: "guiar al grupo", personas: 20, simbolo: "Sembraron un roble y lo regaremos cada semana." });
    expect(t).toContain("Un reconocimiento especial a Ana, por organizar el viaje; a Luis, por guiar al grupo; y a cada una de las 20 personas que nos acompañaron.");
    expect(t).toContain("🌱 Sembraron un roble");
    expect(faltantes(t)).toContain("[enlace a Drive]");
  });
  it("recordatorio y regreso; el regreso no inventa beneficios", () => {
    expect(mensajeRecordatorio({ nombre: "Ana", encuesta: "https://f" })).toBe("¡Hola, Ana! Esperamos que sigan disfrutando los recuerdos de su visita 🌿 Si tienen 2 minutos, su opinión en esta encuesta nos ayuda muchísimo a mejorar: https://f. ¡Gracias!");
    const r = mensajeRegreso({ nombre: "Ana" });
    expect(faltantes(r)).toEqual(["[beneficio de regreso]", "[fecha]"]);
    expect(r).not.toContain("referido");
    const r2 = mensajeRegreso({ nombre: "Ana", beneficio_regreso: "10 % de descuento", fecha_limite: "31 de marzo", beneficio_referido: "5 %", beneficio_tu: "una cena" });
    expect(r2).toContain("tu referido recibe 5 % y tú una cena");
    expect(faltantes(r2)).toEqual([]);
  });
  it("enlace de WhatsApp con indicativo de Colombia", () => {
    expect(enlaceWa("300 123 4567", "Hola")).toBe("https://wa.me/573001234567?text=Hola");
  });
  it("teléfono: de la reserva, de la cotización o de las notas antiguas", () => {
    expect(telefonoDe({ cliente_telefono: "3001" })).toBe("3001");
    expect(telefonoDe({}, { cliente: { telefono: "3002" } })).toBe("3002");
    expect(telefonoDe({ notas: "Desde cotización N° 5 · Tel. 300 765 4321" })).toBe("300 765 4321");
  });
});

describe("encuesta", () => {
  it("las preguntas llevan los textos acordados y el hospedaje solo si hubo noche", () => {
    const sin = preguntasEncuesta({ experiencias: [] });
    expect(sin.some((p) => /hospedaste/.test(p.titulo))).toBe(false);
    expect(sin.some((p) => /cada experiencia/.test(p.titulo))).toBe(false);
    const con = preguntasEncuesta({ hospedaje: true, experiencias: ["Paseo en lancha"], aliados: ["Taller de cestería"] });
    expect(con.find((p) => p.titulo === "¿Dónde te hospedaste?").opciones).toEqual(["Mariposa", "Esmeralda", "Colibrí", "Orquídea", "Ancestros"]);
    expect(con.find((p) => /cada experiencia/.test(p.titulo)).filas).toEqual(["Paseo en lancha", "Taller de cestería"]);
    expect(con.find((p) => /recomiendes/.test(p.titulo))).toMatchObject({ tipo: "escala", desde: 0, hasta: 10 });
    expect(con[0]).toMatchObject({ titulo: "Nombre", obligatoria: true });
  });
  it("experiencias desde la cotización, sin habitaciones, asistencia ni guía", () => {
    const cot = { items: [
      { actividad: "Paseo en lancha", unidad: "persona" }, { actividad: "Asistencia al viajero", unidad: "persona_dia" },
      { actividad: "Habitación Colibrí", unidad: "habitacion_noche" }, { actividad: "Guía profesional", unidad: "grupo_dia" }, { actividad: "Paseo en lancha", unidad: "persona" },
    ] };
    expect(experienciasDeCotizacion(cot)).toEqual(["Paseo en lancha"]);
  });
  it("la hoja que crea el formulario se lee igual que las demás: satisfacción, recomendación y alerta de 6 o menos", () => {
    const preguntas = preguntasEncuesta({ hospedaje: true, experiencias: ["Paseo en lancha"] });
    const enc = ["Marca temporal", ...preguntas.flatMap((p) => (p.tipo === "cuadricula" ? p.filas.map((f) => `${p.titulo} [${f}]`) : [p.titulo]))];
    const fila = (nombre, sat, nps) => enc.map((h) => {
      if (h === "Marca temporal") return "17/01/2027 10:00:00";
      if (h === "Nombre") return nombre;
      if (h === "Número de celular") return "300";
      if (h === "Fecha de tu visita") return "2027-01-15";
      if (/satisfecho/.test(h)) return String(sat);
      if (/recomiendes/.test(h)) return String(nps);
      if (/\[/.test(h)) return "5";
      if (/más disfrutaste/.test(h)) return "La lancha";
      return "";
    });
    const pestaña = { titulo: nombrePestaña(reserva), values: [enc, fila("Ana", 9, 10), fila("Luis", 5, 6)] };
    const rs = parsearPestaña(pestaña);
    expect(rs[0].plan).toBe("2D1N");
    expect(rs.map((r) => [r.satisfaccion, r.nps])).toEqual([[9, 10], [5, 6]]);
    const res = resultadosReserva(rs, 4);
    expect(res).toMatchObject({ respuestas: 2, personas: 4, satisfaccion: 7 });
    expect(res.bajas.map((b) => b.nombre)).toEqual(["Luis"]);
    expect(res.bajas[0].clave).toBe(claveAnonima(rs[1]));
    expect(res.bajas[0].clave).not.toContain("Luis");
    expect(res.comentarios).toContain("La lancha");
  });
});

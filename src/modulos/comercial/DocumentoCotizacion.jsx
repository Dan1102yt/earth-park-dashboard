// La propuesta que recibe el cliente (diseño aprobado). Se dibuja en hojas A4 y de aquí sale el PDF.
// Las fotos llegan ya recortadas (data URL) porque html2canvas no entiende object-fit.
import { forwardRef } from "react";
import { completarEmpresa, CANALES, hayPagos } from "./empresa";
import { pesos, plural, quienesVienen, tituloDia, fechasTexto, duracionTexto, saludo, esSoloHospedaje } from "./calculo";
import { esCelebracion, nombresDelDia, enDosColumnas, repartirHojas, politicaCambio, plazoTexto, incluyeTexto, resumenIncluye } from "./propuesta";
import { nombreHabitacion } from "../../configuracion/habitacionesConfig";

export const TAM_FOTOS = { portada: [1240, 662], dia: [540, 540], tira: [600, 300], opcion: [760, 400], grande: [1240, 760] };

const CSS = `
.cz *{box-sizing:border-box}
.cz{font-family:Outfit,Arial,sans-serif;color:#1f2a1f;line-height:1.3}
.cz-p{width:210mm;height:297mm;position:relative;overflow:hidden;background:#fbfaf5}
.cz-hero{position:relative;overflow:hidden}
.cz-foto{background-size:cover;background-position:center;background-repeat:no-repeat}
.cz-hero>.bg{position:absolute;inset:0}
.cz-hero:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 35%,rgba(20,40,12,.88))}
.cz-logo{position:absolute;top:9mm;left:10mm;width:29mm;height:29mm;border-radius:50%;background:#fff;padding:1mm;z-index:2}
.cz-num{position:absolute;top:11mm;right:10mm;z-index:2;background:#fff;border-radius:3mm;padding:2mm 4mm;font-weight:700;color:#2f5a1a;font-size:11pt}
.cz-ht{position:absolute;left:12mm;right:12mm;bottom:8mm;z-index:2;color:#fff}
.cz-ht small{font-size:10.5pt;color:#d9f99d;letter-spacing:.08em;text-transform:uppercase}
.cz-ht h1{font-family:'Bree Serif',serif;font-size:27pt;margin:1mm 0 0;line-height:1.1;font-weight:400}
.cz-ht p{margin:2mm 0 0;font-size:11pt}
.cz-mar{position:absolute;z-index:3}
.cz-sec{padding:6mm 12mm 0}
.cz-datos{display:grid;gap:3mm}
.cz-dato{background:#fff;border:1px solid #e3ead9;border-radius:3mm;padding:2.5mm 3mm}
.cz-dato b{display:block;font-size:11pt;color:#2f5a1a}
.cz-dato span{font-size:7.5pt;color:#6b7a63;text-transform:uppercase;letter-spacing:.05em}
.cz-msg{font-family:'Bree Serif',serif;color:#2f5a1a;font-size:12pt;line-height:1.4;margin:5mm 0 2mm}
.cz h2{font-family:'Bree Serif',serif;color:#2f5a1a;font-size:15pt;margin:4mm 0 3mm;font-weight:400}
.cz-dcard{display:flex;gap:4mm;background:#fff;border-radius:4mm;overflow:hidden;border:1px solid #e3ead9;margin-bottom:3.5mm}
.cz-dcard img{width:44mm;height:44mm;flex-shrink:0;display:block}
.cz-dcard h3{margin:3mm 0 1mm;font-size:11.5pt;color:#c0461f}
.cz-dcard ul{list-style:none;margin:0 0 3mm;padding-left:0;font-size:9.5pt;line-height:1.45}
.cz-dcard ul.dos{columns:2;column-gap:6mm;font-size:9pt}
.cz-dcard li{break-inside:avoid;position:relative;padding-left:4.5mm}
.cz-dcard li:before{content:"";position:absolute;left:.5mm;top:1.5mm;width:1.7mm;height:1.7mm;border-radius:50%;background:#4d9a2a}
.cz-tot{margin-top:4mm;display:grid;grid-template-columns:1fr 74mm;gap:5mm}
.cz-tbox{background:#2f5a1a;color:#fff;border-radius:4mm;padding:4mm 5mm;font-size:9.8pt}
.cz-tbox div{display:flex;justify-content:space-between;padding:.7mm 0}
.cz-tbox .big{font-size:15pt;font-weight:700;color:#d9f99d;border-top:1px solid rgba(255,255,255,.3);margin-top:1.5mm;padding-top:2mm}
.cz-info{font-size:8.8pt;line-height:1.45}
.cz-info h4{margin:0 0 1mm;color:#2f5a1a;font-size:10pt}
.cz-pie{position:absolute;bottom:0;left:0;right:0;background:#2f5a1a;color:#fff;font-size:8.5pt;padding:3mm 12mm;display:flex;justify-content:space-between}
.cz-fotos{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm;margin-top:3.5mm}
.cz-fotos .cz-foto{height:20mm;border-radius:3mm}
.cz-pagos{display:grid;grid-template-columns:1fr 1fr;gap:3mm;margin-top:4mm}
.cz-pago{display:flex;align-items:center;gap:3mm;background:#fff;border:1px solid #e3ead9;border-radius:3mm;padding:2.5mm 3mm}
.cz-pago img{width:11mm;height:11mm;object-fit:contain;flex-shrink:0}
.cz-pago span{display:block;font-size:7.5pt;color:#6b7a63;text-transform:uppercase;letter-spacing:.05em}
.cz-pago b{display:block;font-size:11.5pt;color:#2f5a1a;letter-spacing:.02em}
.cz-pago small{display:block;font-size:8pt;color:#4b5a43}
.cz-redes{display:flex;justify-content:space-between;gap:2mm 5mm;margin-top:2.5mm}
.cz-red{display:flex;align-items:center;gap:2mm;font-size:9pt;color:#1f2a1f;min-width:0}
.cz-red img{width:6mm;height:6mm;flex-shrink:0}
.cz-red div{min-width:0}
.cz-red span{display:block;font-size:6.8pt;color:#6b7a63;text-transform:uppercase;letter-spacing:.05em}
.cz-red b{display:block;font-weight:600;white-space:nowrap;line-height:1.35}
.cz h4.sub{margin:4mm 0 0;color:#2f5a1a;font-size:10pt;display:flex;align-items:center;gap:2mm}
.cz-ops{display:grid;gap:3.5mm}
.cz-op{background:#fff;border:1px solid #e3ead9;border-radius:4mm;overflow:hidden}
.cz-op .cz-foto{height:46mm}
.cz-op div.tx{padding:3mm 4mm 4mm}
.cz-op small{display:block;font-size:7.5pt;font-weight:700;color:#3f7a22;letter-spacing:.08em;text-transform:uppercase}
.cz-op h3{font-family:'Bree Serif',serif;font-weight:400;margin:.5mm 0 1mm;font-size:13pt;color:#c0461f}
.cz-op p{margin:0;font-size:9pt;line-height:1.4}
.cz-cuenta{display:flex;align-items:center;justify-content:space-between;background:#fff;border:1px solid #e3ead9;border-radius:3mm;padding:2.5mm 9mm;margin-top:4mm}
.cz-cuenta span{display:block;font-size:7pt;color:#6b7a63;text-transform:uppercase;letter-spacing:.06em}
.cz-cuenta b{display:block;font-family:'Bree Serif',serif;font-weight:400;font-size:14pt;color:#2f5a1a}
.cz-cuenta i{font-style:normal;font-size:14pt;color:#6b7a63}
.cz-solo{background:#d3f58a;color:#234610;border-radius:3mm;text-align:center;font-size:11pt;padding:2.2mm 4mm;margin-top:3mm}
.cz-solo b{font-size:13pt}
.cz-sep{background:#234f10;color:#fff;border-radius:4mm;padding:5mm 6mm 3.5mm;margin-top:3.5mm}
.cz-sep .cols{display:grid;grid-template-columns:1fr 1fr;gap:7mm}
.cz-sep h3{font-family:'Bree Serif',serif;font-weight:400;font-size:17pt;color:#d9f99d;margin:0 0 1mm}
.cz-sep p{margin:0;font-size:8.8pt;line-height:1.4}
.cz-plazo{border:1px solid #8fbf5f;border-radius:2.5mm;padding:1.8mm 3mm;margin-top:2.5mm;background:#376a1e}
.cz-sep span.et{display:block;font-size:7pt;color:#d9f99d;text-transform:uppercase;letter-spacing:.06em}
.cz-plazo b{display:block;font-family:'Bree Serif',serif;font-weight:400;font-size:12pt}
.cz-sep b.ant{display:block;font-family:'Bree Serif',serif;font-weight:400;font-size:20pt;line-height:1.15}
.cz-paso{display:flex;align-items:center;gap:3mm;font-size:9.3pt;margin-bottom:2.4mm}
.cz-paso i{font-style:normal;width:6mm;height:6mm;line-height:6mm;border-radius:50%;background:#d3f58a;color:#234610;font-weight:700;text-align:center;flex-shrink:0;font-size:9pt}
.cz-wa{display:block;background:#d3f58a;color:#234610;font-weight:700;font-size:10pt;text-align:center;border-radius:6mm;padding:2.4mm 3mm;margin-top:3.5mm;text-decoration:none}
.cz-sep p.pol{border-top:1px solid rgba(255,255,255,.3);margin-top:3mm;padding-top:2mm;font-size:8pt;color:#e7f5d0}
.cz-ani{display:inline-block;flex-shrink:0}
.cz h2.con-ani{display:flex;align-items:center;gap:3mm}
`;

const Pie = ({ izq, der }) => <div className="cz-pie"><span>{izq}</span><span>{der}</span></div>;

const DocumentoCotizacion = forwardRef(function DocumentoCotizacion({ cot, plan, totales: t, imgs = {}, logo, animales = {}, empresa: empresaGuardada, logosEmpresa = {} }, ref) {
  const empresa = completarEmpresa(empresaGuardada || {});
  const conPagos = hayPagos(empresa);
  const { banco, nequi } = empresa.pagos;
  const dias = t.dias;
  const nombre = cot.cliente?.nombre?.trim() || "familia";
  const origen = cot.cliente?.origen?.trim();
  // Noche con desayuno: la propuesta habla de habitaciones y noches, no de actividades
  const soloHospedaje = esSoloHospedaje(cot, plan);
  const noches = Math.max(1, Number(cot.noches) || plan?.noches || 1);
  const lineasHab = (cot.items || []).filter((i) => i.unidad === "habitacion_noche");
  const prop = cot.cliente?.propuesta || {};
  const personas = (Number(cot.adultos) || 0) + (Number(cot.ninos5) || 0) + (Number(cot.menores5) || 0);
  const hayNinos = Number(cot.menores5) > 0 || Number(cot.ninos5) > 0;
  const duracion = soloHospedaje ? plural(noches, "noche", "noches") : duracionTexto(plan && { ...plan, dias }).replace(" · ", ", ");
  const diasValor = soloHospedaje ? noches : dias;
  const wa = String(empresa.contacto.whatsapp || "").replace(/\D/g, "");
  const enlaceWa = wa ? `https://wa.me/${wa.length === 10 ? `57${wa}` : wa}` : undefined;
  const plazo = plazoTexto(prop.plazo);
  const dosMedios = [banco.numero && banco.nombre, nequi.numero && nequi.nombre].filter(Boolean).join(" o ") || "Bancolombia o Nequi";

  // Tarjetas del plan: los días y, después del día que le toca, la celebración
  const opciones = prop.opciones?.lista?.filter((o) => o.titulo?.trim()) || [];
  const celebraciones = (cot.items || []).filter(esCelebracion);
  const tarjetas = soloHospedaje ? [] : t.porDia.flatMap((d, i) => [
    { titulo: tituloDia(cot.llegada, i, true), nombres: nombresDelDia(d), foto: imgs.dias?.[i] },
    ...celebraciones.filter((c) => (c.dia || 1) === i + 1).map((c) => ({
      titulo: c.especial?.titulo || c.actividad, nombres: (c.especial?.lineas || []).filter((x) => x.trim()), foto: imgs.especial || imgs.dias?.[i],
    })),
  ]);
  const mensaje = saludo(cot.mensaje, nombre);
  const { compacto, hojas, conOpciones } = soloHospedaje
    ? { compacto: false, hojas: [[]], conOpciones: -1 }
    : repartirHojas(tarjetas.map((x) => x.nombres), mensaje, opciones.length);

  const fondo = (src) => (src ? { backgroundImage: `url("${src}")` } : undefined);
  const pieTierra = <Pie izq="Earth Park · Ecoturismo en Macanal, Valle de Tenza" der={[empresa.contacto.whatsapp && `WhatsApp ${empresa.contacto.whatsapp}`, empresa.contacto.web].filter(Boolean).join(" · ")} />;

  const tarjeta = (i) => {
    const { titulo, nombres, foto } = tarjetas[i];
    return (
      <div key={i} className="cz-dcard" style={compacto ? { marginBottom: "2.5mm" } : undefined}>
        {foto && <img src={foto} alt="" style={compacto ? { width: "38mm", height: "38mm" } : undefined} />}
        <div style={{ flex: 1, paddingRight: "4mm" }}>
          <h3>{titulo}</h3>
          <ul className={enDosColumnas(nombres) ? "dos" : ""}>{nombres.map((x, k) => <li key={k}>{x}</li>)}</ul>
        </div>
      </div>
    );
  };

  // La propuesta NO muestra el valor de cada actividad: solo el plan, la celebración, el total, el valor por persona y el anticipo.
  const valorPlan = t.subtotal - (t.celebracion || 0) + (prop.guia_opcional ? 0 : t.guia);

  const cierre = (
    <>
      <div className="cz-tot">
        <div className="cz-info">
          <h4>Incluye</h4>
          {prop.incluye?.trim() || (soloHospedaje
            ? `${plural(noches, "noche", "noches")} de hospedaje en ${lineasHab.length === 1 ? "la habitación" : "las habitaciones"} ${lineasHab.map((l) => nombreHabitacion(l.habitacion)).join(", ")}, con desayuno incluido. Llegada desde las 3 p. m. y salida hasta la 1 p. m.${t.guia ? " Un guía profesional los acompaña." : ""}`
            : incluyeTexto(cot, plan, t))}
          <h4 style={{ marginTop: "2.5mm" }}>No incluye</h4>
          {prop.no_incluye?.trim() || "Transporte."}
          {hayNinos && <><br />Los menores de 5 años no pagan; desde los 5 años pagan tarifa normal.</>}
        </div>
        <div className="cz-tbox">
          <div><span>{soloHospedaje ? "Hospedaje" : "Plan"} {duracion.split(",")[0]} · {plural(personas, "persona", "personas")}</span><span>{pesos(valorPlan)}</span></div>
          {celebraciones.filter((c) => c.precio > 0).map((c, i) => <div key={i} style={{ color: "#d9f99d" }}><span>{c.actividad}</span><span>{pesos(c.precio)}</span></div>)}
          {t.descuentoValor > 0 && <div><span>Descuento ({Math.round(t.descuento * 100)} %)</span><span>−{pesos(t.descuentoValor)}</span></div>}
          {prop.guia_opcional && t.guia > 0 && <div><span>Guía opcional ({plural(t.diasGuia, "día", "días")})</span><span>{pesos(t.guia)}</span></div>}
          <div className="big"><span>Total</span><span>{pesos(t.total)}</span></div>
          <div><span>{personas === t.pagan ? "Por persona" : "Por persona que paga"}</span><span>{pesos(t.porPersona)}</span></div>
          <div><span>Anticipo 50 %</span><span>{pesos(t.anticipo)}</span></div>
          {prop.guia_opcional && t.guia > 0 && <div style={{ fontSize: "8.5pt", color: "#e7f5d0" }}><span>Total sin guía</span><span>{pesos(t.totalSinGuia)}</span></div>}
        </div>
      </div>

      {t.pagan > 1 && (
        <div className="cz-cuenta">
          <div><span>Valor total · {duracion}</span><b>{pesos(t.total)}</b></div><i>÷</i>
          <div><span>{personas === t.pagan ? "Quiénes vienen" : "Quiénes pagan"}</span><b>{plural(t.pagan, "persona", "personas")}</b></div><i>=</i>
          <div><span>Total por persona</span><b>{pesos(t.porPersona)}</b></div>
        </div>
      )}
      {diasValor > 1 && t.pagan > 0 && (
        <div className="cz-solo">Solo <b>{pesos(t.porPersona / diasValor)}</b> por persona por {soloHospedaje ? "noche, con desayuno" : `día${resumenIncluye(cot, plan, t)}`}</div>
      )}

      <div className="cz-sep">
        <div className="cols">
          <div>
            <h3>Separe su fecha hoy</h3>
            <p>Consigne el anticipo y su reserva en Earth Park queda confirmada.</p>
            {plazo && <div className="cz-plazo"><span className="et">Plazo máximo para confirmar la reserva</span><b>{plazo}</b></div>}
            <div style={{ marginTop: "2.5mm" }}><span className="et">Anticipo 50 % para confirmar</span><b className="ant">{pesos(t.anticipo)}</b></div>
          </div>
          <div>
            {[`Consigne el anticipo por ${dosMedios}`, "Envíenos el comprobante por WhatsApp", "Reciba la confirmación de su reserva"].map((x, i) => (
              <div key={i} className="cz-paso"><i>{i + 1}</i><span>{x}</span></div>
            ))}
            {wa && <a className="cz-wa" href={enlaceWa} data-enlace={enlaceWa}>Escribir por WhatsApp · {empresa.contacto.whatsapp}</a>}
          </div>
        </div>
        <p className="pol">El otro 50 % se paga al llegar a Earth Park. {prop.politica?.trim() || politicaCambio(cot.llegada)}</p>
      </div>

      {conPagos ? (
        <>
          <h4 className="sub">Medios de pago</h4>
          <div className="cz-pagos" style={{ marginTop: "2mm" }}>
            {banco.numero && (
              <div className="cz-pago"><img src={logosEmpresa.bancolombia} alt="" />
                <div><span>{banco.nombre} · {banco.tipo}</span><b>{banco.numero}</b>{banco.titular && <small>A nombre de {banco.titular}</small>}</div></div>
            )}
            {nequi.numero && (
              <div className="cz-pago"><img src={logosEmpresa.nequi} alt="" />
                <div><span>{nequi.nombre}</span><b>{nequi.numero}</b>{nequi.titular && <small>A nombre de {nequi.titular}</small>}</div></div>
            )}
          </div>
        </>
      ) : <p style={{ fontSize: "9pt", margin: "3mm 0 0" }}>Les enviamos los datos de Bancolombia o Nequi por WhatsApp.</p>}
      {imgs.tira?.some(Boolean) && <div className="cz-fotos">{imgs.tira.filter(Boolean).map((src, i) => <div key={i} className="cz-foto" style={fondo(src)} />)}</div>}
      <h4 className="sub" style={{ fontFamily: "'Bree Serif',serif", fontWeight: 400, fontSize: "11pt", marginTop: "3mm" }}>Con cariño, Oscar Martín Roa C. y la familia Earth Park{animales.colibriFlor && <img className="cz-ani" src={animales.colibriFlor} alt="" style={{ height: "8mm" }} />}</h4>
      <div className="cz-redes">
        {CANALES.filter((c) => ["whatsapp", "instagram", "tiktok", "web"].includes(c.clave) && empresa.contacto[c.clave]).map((c) => (
          <div key={c.clave} className="cz-red"><img src={logosEmpresa[c.clave]} alt="" /><div><span>{c.nombre}</span><b>{empresa.contacto[c.clave]}</b></div></div>
        ))}
      </div>
    </>
  );

  const anio = cot.llegada ? ` de ${cot.llegada.slice(0, 4)}` : "";
  const datos = [
    ["Para", nombre],
    ["Fechas", cot.cliente?.fechas_texto?.trim() || `${fechasTexto(cot.llegada, soloHospedaje ? noches + 1 : dias)}${anio}`],
    ["Quiénes vienen", cot.cliente?.grupo_texto?.trim() || (hayNinos ? quienesVienen(cot) : plural(personas, "persona", "personas"))],
    ...(origen ? [["Desde", origen]] : []),
  ];

  return (
    <div ref={ref} className="cz tema-fijo">
      <style>{CSS}</style>

      <div className="cz-p" data-hoja>
        <div className="cz-hero" style={{ height: compacto ? "82mm" : "112mm" }}>
          {imgs.portada && <div className="bg cz-foto" style={fondo(imgs.portada)} />}
          {logo && <img className="cz-logo" src={logo} alt="Earth Park" />}
          <div className="cz-num">{cot.numero ? `Cotización N° ${cot.numero}` : "Propuesta"}</div>
          <div className="cz-ht">
            <small>{prop.subtitulo?.trim() || plan?.subtitulo || "Earth Park"}</small>
            <h1>{prop.titulo?.trim() || plan?.nombre || "Su plan en Earth Park"}</h1>
            <p>{soloHospedaje ? `${plural(noches, "noche", "noches")} · desayuno incluido` : duracionTexto(plan && { ...plan, dias })} · Earth Park, Macanal (Boyacá)</p>
          </div>
        </div>
        {animales.mariposaAzul && <img className="cz-mar" src={animales.mariposaAzul} alt="" style={{ top: compacto ? "70mm" : "99mm", right: "8mm", width: "18mm", transform: "rotate(12deg)" }} />}
        <div className="cz-sec">
          <div className="cz-datos" style={{ gridTemplateColumns: origen ? "1.1fr 1.1fr 1.6fr .8fr" : "1.2fr 1.1fr 1.7fr" }}>
            {datos.map(([k, v]) => <div key={k} className="cz-dato"><span>{k}</span><b>{v}</b></div>)}
          </div>
          <p className="cz-msg" style={compacto ? { fontSize: "11pt", margin: "4mm 0 1mm" } : undefined}>{mensaje}</p>
          {soloHospedaje ? (
            <>
              <h2 className="con-ani">Su hospedaje{animales.colibri && <img className="cz-ani" src={animales.colibri} alt="" style={{ height: "11mm", transform: "rotate(-8deg)" }} />}</h2>
              {lineasHab.map((l, i) => (
                <div key={i} className="cz-dcard">
                  {imgs.dias?.[i] && <img src={imgs.dias[i]} alt="" />}
                  <div>
                    <h3>Habitación {nombreHabitacion(l.habitacion)}</h3>
                    <ul>
                      <li>{plural(Number(l.pagan || 0) + Number(l.menores5 || 0), "persona", "personas")}{l.menores5 ? ` (${plural(Number(l.menores5), "menor de 5", "menores de 5")})` : ""}</li>
                      <li>{plural(Number(l.noches) || noches, "noche", "noches")}, desayuno incluido</li>
                      <li>Llegada desde las 3 p. m. · salida hasta la 1 p. m.</li>
                    </ul>
                  </div>
                </div>
              ))}
            </>
          ) : (<>
            <h2 className="con-ani" style={compacto ? { margin: "2mm 0 2.5mm" } : undefined}>Su plan, día a día{animales.colibri && <img className="cz-ani" src={animales.colibri} alt="" style={{ height: "11mm", transform: "rotate(-8deg)" }} />}</h2>
            {hojas[0].map(tarjeta)}
          </>)}
        </div>
        {pieTierra}
      </div>

      {hojas.slice(1).map((indices, k) => {
        const conRecorridos = conOpciones === k + 1;
        return (
          <div key={k} className="cz-p" data-hoja>
            {animales.ave && <img className="cz-mar" src={animales.ave} alt="" style={{ top: "7mm", right: "12mm", width: "20mm" }} />}
            <div className="cz-sec" style={{ paddingTop: "10mm", height: "282mm", display: "flex", flexDirection: "column" }}>
              {indices.length > 0 && <h2>Su plan, día a día <span style={{ fontSize: "10pt", color: "#6b7a63" }}>(continuación)</span></h2>}
              {indices.map(tarjeta)}
              {conRecorridos && (
                <>
                  <h2>Elija el recorrido del día {prop.opciones.dia || dias}</h2>
                  <div className="cz-ops" style={{ gridTemplateColumns: `repeat(${Math.min(3, opciones.length)},1fr)` }}>
                    {opciones.slice(0, 3).map((o, i) => (
                      <div key={i} className="cz-op">
                        {imgs.opciones?.[i] && <div className="cz-foto" style={fondo(imgs.opciones[i])} />}
                        <div className="tx"><small>Opción {i + 1}{o.duracion ? ` · ${o.duracion}` : ""}</small><h3>{o.titulo}</h3><p>{o.texto}</p></div>
                      </div>
                    ))}
                  </div>
                  {prop.opciones.nota?.trim() && <p className="cz-msg" style={{ fontSize: "10.5pt", margin: "4mm 0" }}>{prop.opciones.nota}</p>}
                  {imgs.grande && <div className="cz-foto" style={{ ...fondo(imgs.grande), flex: 1, maxHeight: "110mm", borderRadius: "4mm" }} />}
                </>
              )}
            </div>
            {pieTierra}
          </div>
        );
      })}

      <div className="cz-p" data-hoja>
        {animales.ave && <img className="cz-mar" src={animales.ave} alt="" style={{ top: "6mm", right: "12mm", width: "20mm" }} />}
        <div className="cz-sec" style={{ paddingTop: "9mm" }}>
          <h2 className="con-ani">Su inversión y cómo reservar{animales.abeja && <img className="cz-ani" src={animales.abeja} alt="" style={{ height: "8mm", transform: "rotate(10deg)" }} />}</h2>
          <p className="cz-msg" style={{ fontSize: "10.5pt", margin: "-1mm 0 0" }}>
            Esta es nuestra propuesta para ustedes. Si quieren cambiar alguna actividad, con toda tranquilidad nos dicen y la ajustamos a su gusto.
          </p>
          {cierre}
        </div>
        <Pie izq="Vereda El Dátil, Macanal, Boyacá" der={[empresa.contacto.whatsapp && `WhatsApp ${empresa.contacto.whatsapp}`, empresa.contacto.instagram].filter(Boolean).join(" · ")} />
      </div>
    </div>
  );
});

export default DocumentoCotizacion;

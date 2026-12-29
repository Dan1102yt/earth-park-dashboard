/**
 * Earth Park — crea la encuesta de postvisita de una reserva (Google Forms).
 *
 * Se publica como aplicación web (Implementar → Nueva implementación → Aplicación web,
 * "Ejecutar como: yo", "Quién tiene acceso: cualquier persona"). Solo lo llama el Worker de Cloudflare
 * (ruta POST /encuestas/crear), que le agrega la clave. La clave y el ID de la hoja NO van en el código:
 * van en Configuración del proyecto → Propiedades del script:
 *   CLAVE       → la misma que ENCUESTAS_SCRIPT_CLAVE en Cloudflare
 *   HOJA_ID     → el ID de la hoja de respuestas (la misma que lee /sheets/read-encuestas)
 *
 * Recibe: { clave, reserva_id, titulo, pestaña, preguntas: [{ tipo, titulo, obligatoria, opciones, filas, desde, hasta }] }
 * Devuelve: { url, url_editar, pestaña, ya_existia }
 * Es idempotente por reserva_id: si ya se creó, devuelve el mismo formulario.
 */

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var datos = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!props.getProperty("CLAVE") || datos.clave !== props.getProperty("CLAVE")) return responder({ error: "Clave incorrecta" });
    if (!datos.reserva_id || !datos.pestaña || !datos.preguntas) return responder({ error: "Faltan datos" });
    var hojaId = props.getProperty("HOJA_ID");
    if (!hojaId) return responder({ error: "Falta HOJA_ID en las propiedades del script" });

    // Un pedido a la vez
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      // Idempotente: la misma reserva devuelve el mismo formulario (se revisa con el candado puesto,
      // para que un doble clic no cree dos)
      var claveReserva = "reserva_" + datos.reserva_id;
      var guardado = props.getProperty(claveReserva);
      if (guardado) {
        var previo = JSON.parse(guardado);
        try {
          var f0 = FormApp.openById(previo.form_id);
          return responder({ url: f0.getPublishedUrl(), url_editar: f0.getEditUrl(), pestaña: previo.pestaña, ya_existia: true });
        } catch (err) {
          props.deleteProperty(claveReserva); // lo borraron a mano: se crea de nuevo
        }
      }

      var form = FormApp.create(datos.titulo || datos.pestaña);
      form.setDescription("Tu opinión nos ayuda a cuidar cada detalle de Earth Park. Gracias por tomarte unos minutos. 🌿");
      form.setCollectEmail(false);
      datos.preguntas.forEach(function (p) { agregarPregunta(form, p); });

      // Publicado y verificado
      if (typeof form.setPublished === "function") form.setPublished(true);
      if (typeof form.isPublished === "function" && !form.isPublished()) throw new Error("El formulario no quedó publicado");
      form.setAcceptingResponses(true);

      // Las respuestas van a la misma hoja, en una pestaña nueva con el nombre de la reserva
      var hoja = SpreadsheetApp.openById(hojaId);
      form.setDestination(FormApp.DestinationType.SPREADSHEET, hojaId);
      SpreadsheetApp.flush();
      var pestaña = nombreUnico(hoja, datos.pestaña);
      var urlForm = form.getEditUrl().replace(/\/edit.*$/, "");
      var tab = buscarPestaña(hoja, form, urlForm);
      if (!tab) throw new Error("No encontré la pestaña de respuestas del formulario");
      tab.setName(pestaña);

      props.setProperty(claveReserva, JSON.stringify({ form_id: form.getId(), pestaña: pestaña }));
      return responder({ url: form.getPublishedUrl(), url_editar: form.getEditUrl(), pestaña: pestaña, ya_existia: false });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return responder({ error: String(err && err.message || err) });
  }
}

function agregarPregunta(form, p) {
  var obligatoria = p.obligatoria === true;
  var item;
  switch (p.tipo) {
    case "texto":
      item = form.addTextItem().setTitle(p.titulo);
      break;
    case "parrafo":
      item = form.addParagraphTextItem().setTitle(p.titulo);
      break;
    case "fecha":
      item = form.addDateItem().setTitle(p.titulo);
      break;
    case "opcion":
      item = form.addMultipleChoiceItem().setTitle(p.titulo).setChoiceValues(p.opciones || []);
      break;
    case "escala":
      item = form.addScaleItem().setTitle(p.titulo).setBounds(p.desde, p.hasta);
      break;
    case "cuadricula":
      item = form.addGridItem().setTitle(p.titulo).setRows(p.filas || []).setColumns(["1", "2", "3", "4", "5"]);
      break;
    default:
      return;
  }
  if (item.setRequired) item.setRequired(obligatoria);
}

// La pestaña nueva es la que tiene la URL de este formulario
function buscarPestaña(hoja, form, urlForm) {
  for (var intento = 0; intento < 5; intento++) {
    var tabs = hoja.getSheets();
    for (var i = 0; i < tabs.length; i++) {
      var u = tabs[i].getFormUrl && tabs[i].getFormUrl();
      if (u && (u.indexOf(form.getId()) >= 0 || u.replace(/\/viewform.*$/, "").replace(/\/edit.*$/, "") === urlForm)) return tabs[i];
    }
    Utilities.sleep(1500);
    SpreadsheetApp.flush();
  }
  return null;
}

// Sin signos que Google no admite, de máximo 100 caracteres y sin repetir otra pestaña
function nombreUnico(hoja, nombre) {
  var base = String(nombre).replace(/[\[\]*?\/\\:'"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  var usados = {};
  hoja.getSheets().forEach(function (s) { usados[s.getName().toLowerCase()] = true; });
  if (!usados[base.toLowerCase()]) return base;
  for (var i = 2; ; i++) {
    var extra = " (" + i + ")";
    var otro = base.slice(0, 100 - extra.length) + extra;
    if (!usados[otro.toLowerCase()]) return otro;
  }
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

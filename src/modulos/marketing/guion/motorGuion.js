// Dibuja un fotograma del video con guion propio, en vertical (1080×1920) o horizontal (1920×1080).
// Fotos reales con movimiento de cámara suave, fundidos, texto en pantalla, subtítulos opcionales
// y un cierre con el logo, una mariposa volando, la llamada a la acción y los datos de contacto.
import { FUNDIDO, RETRASO_VOZ, indiceEn, gruposDePalabras } from "./linea";

export const FORMATOS = {
  vertical: { ancho: 1080, alto: 1920, nombre: "Vertical 9:16" },
  horizontal: { ancho: 1920, alto: 1080, nombre: "Horizontal 16:9" },
};

const VERDE = "#a3e635";

// Dónde va cada cosa (fracción del alto). En vertical se respetan las zonas que tapan Instagram y TikTok
// (arriba el nombre de la cuenta, abajo los botones y la descripción).
export const POSICIONES = ["arriba", "centro", "abajo"];
// Texto arriba: el borde de arriba del bloque (con la rayita verde) arranca en esa fracción, justo debajo del nombre de la cuenta.
// Texto abajo: la última línea termina en esa fracción, justo encima de los botones y la descripción.
const ZONA_TEXTO = { vertical: { arriba: 0.13, centro: 0.5, abajo: 0.8 }, horizontal: { arriba: 0.08, centro: 0.52, abajo: 0.88 } };
const ZONA_SUBS = { vertical: { arriba: 0.16, abajo: 0.84 }, horizontal: { arriba: 0.11, abajo: 0.92 } };

/**
 * Línea base de la primera línea del texto en pantalla.
 * Si los subtítulos van del mismo lado que el texto, el texto se corre hacia el centro para no chocar.
 */
export function yTexto({ W, H, pos = "centro", posSubs = "abajo", conSubs = false, lineas = 1, tam = 76 }) {
  const f = H > W ? "vertical" : "horizontal";
  const z = ZONA_TEXTO[f][pos] ?? ZONA_TEXTO[f].centro;
  const alto = lineas * tam * 1.12;
  const empuje = conSubs && posSubs === pos ? tam * 1.5 : 0;
  if (pos === "arriba") return H * z + tam * 1.05 + empuje;
  if (pos === "abajo") return H * z - (lineas - 1) * tam * 1.12 - empuje;
  return H * z - alto / 2 + tam * 0.85;
}

export const ySubtitulos = ({ W, H, posSubs = "abajo" }) => H * (ZONA_SUBS[H > W ? "vertical" : "horizontal"][posSubs] ?? 0.84);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (k) => k * k * (3 - 2 * k);
const salida = (k) => 1 - Math.pow(1 - k, 3);

// Movimiento de cámara de cada plano (4 variantes que se alternan)
function encuadre(variante, k) {
  const e = suave(clamp(k));
  switch (variante) {
    case 0: return { s: 1.04 + 0.12 * e, dx: 0, dy: 0 };             // acercar
    case 1: return { s: 1.16 - 0.10 * e, dx: 0, dy: 0 };             // alejar
    case 2: return { s: 1.12, dx: -0.04 + 0.08 * e, dy: 0 };          // paneo a la derecha
    default: return { s: 1.12, dx: 0.04 - 0.08 * e, dy: -0.01 };      // paneo a la izquierda
  }
}

function foto(ctx, img, W, H, variante, k, desenfoque = 0) {
  if (!img) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#14310f");
    g.addColorStop(1, "#071a07");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return;
  }
  const { s, dx, dy } = encuadre(variante, k);
  const base = Math.max(W / img.width, H / img.height) * s;
  const w = img.width * base;
  const h = img.height * base;
  if (desenfoque) ctx.filter = `blur(${desenfoque}px)`;
  ctx.drawImage(img, (W - w) / 2 + dx * W, (H - h) / 2 + dy * H, w, h);
  if (desenfoque) ctx.filter = "none";
}

function plano(ctx, p, t, rec) {
  const k = (t - p.inicio) / p.duracion;
  if (p.video) {
    const v = rec.videos?.get(p.video.ref);
    if (v?.el && v.el.readyState >= 2) {
      // El video ya viene en movimiento: solo un acercamiento muy leve
      const el = v.el;
      const s = 1.02 + 0.04 * clamp(k);
      const base = Math.max(rec.W / el.videoWidth, rec.H / el.videoHeight) * s;
      const w = el.videoWidth * base;
      const h = el.videoHeight * base;
      if (p.cierre) ctx.filter = "blur(18px)";
      ctx.drawImage(el, (rec.W - w) / 2, (rec.H - h) / 2, w, h);
      if (p.cierre) ctx.filter = "none";
      return;
    }
    foto(ctx, null, rec.W, rec.H, 0, 0);
    return;
  }
  foto(ctx, rec.imagenes.get(p.foto), rec.W, rec.H, p.variante, k, p.cierre ? 18 : 0);
}

function gradacion(ctx, W, H, cierre) {
  // Viñeta + oscurecer abajo (donde va el texto) para que siempre se lea
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
  g.addColorStop(0, "rgba(5,15,5,0)");
  g.addColorStop(1, "rgba(5,15,5,0.78)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.45, W, H * 0.55);
  const arriba = ctx.createLinearGradient(0, 0, 0, H * 0.32);
  arriba.addColorStop(0, "rgba(5,15,5,0.5)");
  arriba.addColorStop(1, "rgba(5,15,5,0)");
  ctx.fillStyle = arriba;
  ctx.fillRect(0, 0, W, H * 0.32);
  if (cierre) {
    ctx.fillStyle = "rgba(6,20,6,0.55)";
    ctx.fillRect(0, 0, W, H);
  }
}

function lineas(ctx, texto, maxW) {
  // Respeta saltos de línea explícitos (\n) como párrafos separados
  const parrafos = String(texto || "").split(/\n/);
  const out = [];
  for (const parrafo of parrafos) {
    const palabras = parrafo.trim().split(/\s+/).filter(Boolean);
    if (!palabras.length) { out.push(""); continue; } // línea en blanco entre párrafos
    let l = "";
    for (const p of palabras) {
      const prueba = l ? `${l} ${p}` : p;
      if (ctx.measureText(prueba).width > maxW && l) { out.push(l); l = p; } else l = prueba;
    }
    if (l) out.push(l);
  }
  return out;
}

function textoSombra(ctx, txt, x, y) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  ctx.fillText(txt, x, y);
  ctx.restore();
}

// Texto en pantalla de la escena: entra subiendo, sale desvaneciendo
function textoEnPantalla(ctx, escena, t, rec) {
  if (!escena.texto) return;
  const { W, H } = rec;
  const vertical = H > W;
  const lt = t - escena.inicio;
  const entra = salida(clamp((lt - 0.3) / 0.55));
  const sale = clamp((escena.duracion - lt) / 0.35);
  const a = Math.min(entra, sale);
  if (a <= 0) return;
  const tam = vertical ? 76 : 66;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = `${tam}px "Bree Serif", Georgia, serif`;
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "alphabetic";
  const maxW = vertical ? W * 0.84 : W * 0.6;
  const ls = lineas(ctx, escena.texto, maxW);
  const pos = escena.posTexto || rec.posTexto || "centro";
  const y0 = yTexto({ W, H, pos, posSubs: rec.posSubs, conSubs: rec.subtitulos && !!escena.voz?.palabras?.length, lineas: ls.length, tam }) + (1 - entra) * 40;
  const x = vertical ? W / 2 : W * 0.07;
  ctx.textAlign = vertical ? "center" : "left";
  // Rayita verde arriba del texto
  ctx.fillStyle = VERDE;
  const barra = vertical ? 120 : 110;
  ctx.fillRect(vertical ? x - (barra / 2) * entra : x, y0 - tam * 0.95, barra * entra, 8);
  ctx.fillStyle = "#ffffff";
  // maxW como límite duro en fillText para que nunca se salga del canvas
  ls.forEach((l, i) => {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillText(l, x, y0 + i * tam * 1.12, maxW);
    ctx.restore();
  });
  ctx.restore();
}

function subtitulos(ctx, escena, t, rec) {
  const pal = escena.voz?.palabras;
  if (!rec.subtitulos || !pal?.length) return;
  const { W, H } = rec;
  const vertical = H > W;
  const lt = t - escena.inicio - RETRASO_VOZ;
  const g = gruposDePalabras(pal).find((x) => lt >= x.ini - 0.05 && lt <= x.fin + 0.25);
  if (!g) return;
  const tam = vertical ? 46 : 40;
  ctx.save();
  ctx.font = `600 ${tam}px Outfit, Arial, sans-serif`;
  ctx.textAlign = "center";
  const w = Math.min(ctx.measureText(g.texto).width, W * 0.86) + 44;
  const y = ySubtitulos({ W, H, posSubs: rec.posSubs });
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.roundRect(W / 2 - w / 2, y - tam - 6, w, tam + 26, 16);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(g.texto, W / 2, y, W * 0.86);
  ctx.restore();
}

function logoEsquina(ctx, rec, alpha) {
  if (!rec.logo || alpha <= 0) return;
  const { W, H } = rec;
  const s = Math.min(W, H) * 0.11;
  ctx.save();
  ctx.globalAlpha = 0.9 * alpha;
  ctx.beginPath();
  ctx.arc(W - s * 0.75 - 24, s * 0.75 + 24, s * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fill();
  ctx.clip(); // el logo trae fondo blanco cuadrado: se recorta en círculo
  ctx.drawImage(rec.logo, W - s * 1.25 - 24, s * 0.25 + 24, s, s);
  ctx.restore();
}

function mariposa(ctx, rec, lt) {
  if (!rec.mariposa) return;
  const { W, H } = rec;
  const k = clamp(lt / 4.5);
  const x = W * (-0.1 + 1.25 * k);
  const y = H * (0.5 - 0.22 * k) + Math.sin(lt * 2.6) * H * 0.04;
  const tam = Math.min(W, H) * 0.12;
  const aleteo = 0.55 + 0.45 * Math.abs(Math.sin(lt * 11));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.25 + Math.sin(lt * 2) * 0.12);
  ctx.scale(aleteo, 1);
  ctx.drawImage(rec.mariposa, -tam / 2, -tam / 2, tam, (tam * rec.mariposa.height) / rec.mariposa.width);
  ctx.restore();
}

export const BANNER_INICIAL = "Escribe NAVIDAD al WhatsApp";

/** Texto del banner del cierre: el de la escena; si no tiene, el botón final del proyecto o el inicial. */
export const textoBanner = (escena, rec) => escena.banner ?? (rec?.cta || BANNER_INICIAL);

const soloDigitos = (s) => String(s || "").replace(/\D/g, "");

/**
 * Busca el tamaño de letra para que el banner quepa en maxW: primero en una línea bajando la letra
 * hasta el 75 %; si no cabe, en dos líneas; y si aún no, sigue bajando la letra hasta que quepa.
 */
function ajustarBanner(ctx, txt, maxW, tamMax, fuente) {
  const ancho = (l) => ctx.measureText(l).width;
  const palabras = txt.split(/\s+/).filter(Boolean);
  const dosLineas = () => {
    let mejor = null;
    for (let i = 1; i < palabras.length; i++) {
      const ls = [palabras.slice(0, i).join(" "), palabras.slice(i).join(" ")];
      const w = Math.max(...ls.map(ancho));
      if (!mejor || w < mejor.w) mejor = { ls, w };
    }
    return mejor;
  };
  const tamMin = Math.round(tamMax * 0.75);
  for (let tam = tamMax; tam >= tamMin; tam -= 2) {
    ctx.font = fuente(tam);
    if (ancho(txt) <= maxW) return { tam, lineas: [txt] };
  }
  for (let tam = tamMax; tam >= 10; tam -= 2) {
    ctx.font = fuente(tam);
    const d = palabras.length > 1 ? dosLineas() : null;
    if (d && d.w <= maxW) return { tam, lineas: d.ls };
    if (!d && ancho(txt) <= maxW) return { tam, lineas: [txt] };
  }
  // Palabra larguísima: se escala en proporción para que quepa sí o sí
  ctx.font = fuente(10);
  const ls = palabras.length > 1 ? dosLineas().ls : [txt];
  const w = Math.max(...ls.map(ancho));
  return { tam: Math.max(1, Math.floor((10 * maxW) / w)), lineas: ls };
}

function cierre(ctx, escena, t, rec) {
  const { W, H } = rec;
  const vertical = H > W;
  const lt = t - escena.inicio;
  const cx = W / 2;

  // Logo que aparece con un pequeño rebote
  const kl = clamp(lt / 0.8);
  const rebote = kl < 1 ? salida(kl) * (1 + 0.12 * Math.sin(kl * Math.PI)) : 1;
  const tamLogo = (vertical ? W * 0.42 : H * 0.36) * rebote;
  const yLogo = vertical ? H * 0.27 : H * 0.3;
  if (rec.logo && tamLogo > 1) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, yLogo, tamLogo * 0.56, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = 30;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, yLogo, tamLogo * 0.56, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(rec.logo, cx - tamLogo / 2, yLogo - tamLogo / 2, tamLogo, tamLogo);
    ctx.restore();
  }

  mariposa(ctx, rec, lt);

  // Banner de llamada a la acción: nunca se sale del ancho del video
  const txtBanner = String(textoBanner(escena, rec) || "").trim();
  const yBanner = vertical ? H * 0.5 : H * 0.6;
  let finBanner = 0; // borde inferior del banner, para que el texto de abajo no se monte
  if (txtBanner) {
    const tamMax = vertical ? 84 : 72;
    const relleno = 45; // espacio a cada lado dentro del banner
    const margen = W * 0.06; // margen lateral del video
    const fuente = (tam) => `${tam}px "Bree Serif", Georgia, serif`;
    ctx.save();
    const { tam, lineas: ls } = ajustarBanner(ctx, txtBanner, W - 2 * margen - 2 * relleno, tamMax, fuente);
    ctx.restore();
    const interlinea = tam * 1.15;
    const alto = tam * 1.45 + (ls.length - 1) * interlinea;
    const arriba = yBanner - tam * 0.95;
    finBanner = arriba + alto;
    const kc = salida(clamp((lt - 0.7) / 0.5));
    if (kc > 0) {
      ctx.save();
      ctx.globalAlpha = kc;
      ctx.font = fuente(tam);
      ctx.textAlign = "center";
      const w = Math.min(Math.max(...ls.map((l) => ctx.measureText(l).width)) + 2 * relleno, W - 2 * margen);
      const dy = (1 - kc) * 30;
      ctx.fillStyle = VERDE;
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, arriba + dy, w, alto, Math.min(tam * 0.72, alto / 2));
      ctx.fill();
      ctx.fillStyle = "#14310f";
      ls.forEach((l, i) => ctx.fillText(l, cx, yBanner + tam * 0.18 + i * interlinea + dy));
      ctx.restore();
    }
  }

  // Frase de la escena y contacto
  const kt = clamp((lt - 1.2) / 0.5);
  if (kt > 0) {
    ctx.save();
    ctx.globalAlpha = kt;
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    const tam = vertical ? 44 : 38;
    ctx.font = `600 ${tam}px Outfit, Arial, sans-serif`;
    let y = Math.max(vertical ? H * 0.6 : H * 0.74, finBanner + tam * 1.3);
    if (escena.texto) { lineas(ctx, escena.texto, W * 0.84).forEach((l) => { textoSombra(ctx, l, cx, y); y += tam * 1.25; }); y += tam * 0.4; }
    ctx.fillStyle = "#e7f5d0";
    // Si el teléfono ya aparece en la frase o en el banner, no se repite en los datos de contacto
    const yaDicho = soloDigitos(`${escena.texto || ""} ${txtBanner}`);
    const datos = (rec.contacto || []).filter(Boolean).filter((d) => {
      const n = soloDigitos(d);
      return n.length < 7 || !yaDicho.includes(n);
    });
    const maxContactoW = W * 0.88;

    // Función auxiliar: ajusta el tamaño de fuente para que el texto quepa en maxW
    const dibujarDato = (d, tamBase) => {
      let tamD = tamBase;
      ctx.font = `${tamD}px Outfit, Arial, sans-serif`;
      while (ctx.measureText(d).width > maxContactoW && tamD > 18) {
        tamD -= 2;
        ctx.font = `${tamD}px Outfit, Arial, sans-serif`;
      }
      textoSombra(ctx, d, cx, y);
      y += tamD * 1.2;
    };

    const tamContacto = tam * 0.9;
    if (vertical) {
      datos.forEach((d) => dibujarDato(d, tamContacto));
    } else {
      // En horizontal: intentar en una línea; si no cabe, uno por línea
      ctx.font = `${tamContacto}px Outfit, Arial, sans-serif`;
      const lineaJunta = datos.join("   ·   ");
      if (ctx.measureText(lineaJunta).width <= maxContactoW) {
        textoSombra(ctx, lineaJunta, cx, y);
      } else {
        datos.forEach((d) => dibujarDato(d, tamContacto));
      }
    }
    ctx.restore();
  }
}

/**
 * linea: resultado de armarLinea · t: segundo · rec: { W, H, imagenes (Map ref→imagen), logo, mariposa, cta, contacto, subtitulos }
 */
export function dibujarFrameGuion(ctx, linea, t, rec) {
  const { W, H } = rec;
  const { escenas, planos, total } = linea;
  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  // Warm-up: forzar que el canvas cargue las fuentes antes de medir
  ctx.font = `76px "Bree Serif", Georgia, serif`;
  ctx.measureText("W");
  ctx.font = `600 46px Outfit, Arial, sans-serif`;
  ctx.measureText("W");

  // Foto con fundido entre planos
  const ip = indiceEn(planos, t);
  const p = planos[ip];
  if (p) {
    const lt = t - p.inicio;
    if (ip > 0 && lt < FUNDIDO) {
      plano(ctx, planos[ip - 1], t, rec);
      ctx.globalAlpha = suave(lt / FUNDIDO);
      plano(ctx, p, t, rec);
      ctx.globalAlpha = 1;
    } else plano(ctx, p, t, rec);
  }

  const ie = indiceEn(escenas, t);
  const e = escenas[ie];
  if (e) {
    gradacion(ctx, W, H, e.cierre);
    if (e.cierre) cierre(ctx, e, t, rec);
    else {
      textoEnPantalla(ctx, e, t, rec);
      subtitulos(ctx, e, t, rec);
      logoEsquina(ctx, rec, clamp(t / 0.8));
    }
  }

  // Salida a negro. El inicio va directo a la imagen: Instagram y TikTok muestran el primer cuadro.
  const negro = clamp((t - (total - 0.6)) / 0.6);
  if (negro > 0) {
    ctx.fillStyle = `rgba(0,0,0,${negro})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

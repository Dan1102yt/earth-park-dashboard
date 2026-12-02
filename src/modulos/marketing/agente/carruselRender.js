// Dibuja cada slide del carrusel en un canvas 1080×1350 (formato 4:5, el que más
// espacio ocupa en el feed de Instagram) y lo exporta como PNG.
//
// Diseño: limpio y con ritmo. Barra de progreso arriba, etiqueta corta, título fuerte con las
// palabras clave en letra serif del color del tema, un dato grande cuando hay cifra protagonista,
// lista numerada sobre un panel translúcido y una mariposa como detalle de marca.

export const ANCHO = 1080;
export const ALTO = 1350;

import { TEMAS } from "../animado/motor";

let ACENTO = "#a3e635";
let TEMA = TEMAS.bosque;
const BLANCO = "#ffffff";
const SUAVE = "rgba(255,255,255,0.86)";
const TENUE = "rgba(255,255,255,0.62)";
const SANS = "Outfit, Inter, system-ui, sans-serif";
const TEXTO = "Inter, system-ui, sans-serif";
const SERIF = "'Bree Serif', Georgia, serif";
const PAD = 88;
const MAX_W = ANCHO - PAD * 2;
const BASE = import.meta.env.BASE_URL || "/";

let fuentesListas = null;
function cargarFuentes() {
  if (!fuentesListas) {
    fuentesListas = Promise.all([
      document.fonts?.load(`800 80px Outfit`),
      document.fonts?.load(`600 30px Outfit`),
      document.fonts?.load(`500 40px Inter`),
      document.fonts?.load(`400 80px 'Bree Serif'`),
    ]).catch(() => {});
  }
  return fuentesListas;
}

export function cargarImagen(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

let logoPromesa = null;
const cargarLogo = () => (logoPromesa ||= cargarImagen(`${BASE}logo-earth-park.png`));
let mariposaPromesa = null;
const cargarMariposa = () => (mariposaPromesa ||= cargarImagen(`${BASE}cotizacion/animal-5.png`));

const espaciado = (ctx, px) => { if ("letterSpacing" in ctx) ctx.letterSpacing = `${px}px`; };

/* ─── Texto con resaltados ────────────────────────────────── */

// "Lo que *nadie* te dice" → tokens; los resaltados van en serif y en el color del tema
function tokenizar(texto) {
  const tokens = [];
  String(texto || "").split(/(\*[^*]+\*)/g).forEach((parte) => {
    const resaltado = parte.length > 2 && parte.startsWith("*") && parte.endsWith("*");
    const limpio = resaltado ? parte.slice(1, -1) : parte;
    // Si la parte empieza pegada a la anterior (ej. "*Boyacense*?"), el signo va sin espacio
    const pegada = tokens.length && /^[^\s]/.test(parte) && !resaltado;
    limpio.split(/\s+/).filter(Boolean).forEach((t, k) => tokens.push({ t, h: resaltado, pegado: pegada && k === 0 }));
  });
  return tokens;
}

const fuenteDe = (estilo, h, t) => (h && estilo.serifResaltado
  ? `400 ${Math.round(t * 1.04)}px ${SERIF}`
  : `${estilo.peso} ${t}px ${estilo.familia}`);

function partirLineas(ctx, tokens, maxW, estilo, t) {
  const lineas = [];
  let actual = [];
  let ancho = 0;
  espaciado(ctx, 0);
  ctx.font = `${estilo.peso} ${t}px ${estilo.familia}`;
  const esp = ctx.measureText(" ").width * (estilo.serifResaltado ? 1.05 : 1);
  for (const tok of tokens) {
    espaciado(ctx, tok.h && estilo.serifResaltado ? 0 : estilo.espacio || 0);
    ctx.font = fuenteDe(estilo, tok.h, t);
    const w = ctx.measureText(tok.t).width;
    const sep = tok.pegado ? 0 : esp;
    if (actual.length && !tok.pegado && ancho + sep + w > maxW) { lineas.push(actual); actual = []; ancho = 0; }
    actual.push({ ...tok, w });
    ancho += (actual.length > 1 ? sep : 0) + w;
  }
  if (actual.length) lineas.push(actual);
  return { lineas, esp };
}

// Ajusta el tamaño de letra hasta que el texto quepa en maxLineas
function medir(ctx, texto, estilo) {
  const tokens = tokenizar(texto);
  let t = estilo.tamaño;
  let r;
  do {
    espaciado(ctx, estilo.espacio || 0);
    r = partirLineas(ctx, tokens, estilo.maxW || MAX_W, estilo, t);
    if (r.lineas.length <= estilo.maxLineas) break;
    t -= 4;
  } while (t >= estilo.minTamaño);
  espaciado(ctx, 0);
  return { ...r, tamaño: t, estilo, inter: estilo.inter || 1.1 };
}

const altoDe = (b) => (b ? b.lineas.length * b.tamaño * b.inter : 0);

function escribir(ctx, b, x, y, { color = BLANCO, centro = false } = {}) {
  if (!b) return y;
  ctx.textBaseline = "alphabetic";
  const alto = b.tamaño * b.inter;
  b.lineas.forEach((linea, i) => {
    const anchoLinea = linea.reduce((s, tk, j) => s + tk.w + (j && !tk.pegado ? b.esp : 0), 0);
    let cx = centro ? x - anchoLinea / 2 : x;
    const base = y + i * alto + b.tamaño * 0.92;
    linea.forEach((tk, j) => {
      if (j && tk.pegado) cx -= b.esp;
      espaciado(ctx, tk.h && b.estilo.serifResaltado ? 0 : b.estilo.espacio || 0);
      ctx.font = fuenteDe(b.estilo, tk.h, b.tamaño);
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = tk.h ? ACENTO : color;
      ctx.fillText(tk.t, cx, base);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      cx += tk.w + b.esp;
    });
  });
  espaciado(ctx, 0);
  return y + b.lineas.length * alto;
}

/* ─── Piezas gráficas ─────────────────────────────────────── */

function rectRedondo(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cubrir(ctx, img, x, y, w, h) {
  const r = Math.max(w / img.width, h / img.height);
  const sw = w / r, sh = h / r;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

function collage(ctx, imgs) {
  const g = 8;
  const cajas = {
    2: [[0, 0, ANCHO, ALTO / 2 - g / 2], [0, ALTO / 2 + g / 2, ANCHO, ALTO / 2 - g / 2]],
    3: [[0, 0, ANCHO, ALTO * 0.55 - g / 2], [0, ALTO * 0.55 + g / 2, ANCHO / 2 - g / 2, ALTO * 0.45 - g / 2], [ANCHO / 2 + g / 2, ALTO * 0.55 + g / 2, ANCHO / 2 - g / 2, ALTO * 0.45 - g / 2]],
    4: [[0, 0, ANCHO / 2 - g / 2, ALTO / 2 - g / 2], [ANCHO / 2 + g / 2, 0, ANCHO / 2 - g / 2, ALTO / 2 - g / 2],
      [0, ALTO / 2 + g / 2, ANCHO / 2 - g / 2, ALTO / 2 - g / 2], [ANCHO / 2 + g / 2, ALTO / 2 + g / 2, ANCHO / 2 - g / 2, ALTO / 2 - g / 2]],
  }[Math.min(4, imgs.length)];
  ctx.fillStyle = TEMA.fondo; ctx.fillRect(0, 0, ANCHO, ALTO);
  cajas.forEach((c, i) => cubrir(ctx, imgs[i], ...c));
}

function dibujarFondo(ctx, img, tipo) {
  const imgs = (Array.isArray(img) ? img : [img]).filter(Boolean);
  if (imgs.length > 1) collage(ctx, imgs);
  else if (imgs.length === 1) cubrir(ctx, imgs[0], 0, 0, ANCHO, ALTO);
  else {
    const g = ctx.createLinearGradient(0, 0, ANCHO, ALTO);
    g.addColorStop(0, TEMA.fondo2);
    g.addColorStop(1, TEMA.fondo);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ANCHO, ALTO);
    ctx.fillStyle = TEMA.brillo;
    ctx.beginPath(); ctx.arc(ANCHO * 0.82, ALTO * 0.18, 520, 0, Math.PI * 2); ctx.fill();
  }
  // Velo: suave arriba (cabecera), limpio al centro y profundo abajo (texto)
  const ov = ctx.createLinearGradient(0, 0, 0, ALTO);
  if (tipo === "cta") {
    ov.addColorStop(0, "rgba(3,12,4,0.55)");
    ov.addColorStop(0.5, "rgba(3,12,4,0.62)");
    ov.addColorStop(1, "rgba(3,12,4,0.85)");
  } else {
    ov.addColorStop(0, "rgba(3,12,4,0.50)");
    ov.addColorStop(0.2, "rgba(3,12,4,0.0)");
    ov.addColorStop(1, "rgba(3,12,4,0.35)");
  }
  ctx.fillStyle = ov;
  ctx.fillRect(0, 0, ANCHO, ALTO);
}

// Barra de progreso (como las historias) + marca
function dibujarCabecera(ctx, logo, indice, total) {
  const y = 54;
  const gap = 10;
  const w = (MAX_W - gap * (total - 1)) / total;
  for (let i = 0; i < total; i++) {
    rectRedondo(ctx, PAD + i * (w + gap), y, w, 6, 3);
    ctx.fillStyle = i <= indice ? ACENTO : "rgba(255,255,255,0.28)";
    ctx.fill();
  }
  let x = PAD;
  const cy = 128;
  if (logo) {
    const r = 30;
    ctx.save();
    ctx.beginPath(); ctx.arc(x + r, cy, r, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.fill();
    ctx.clip();
    ctx.drawImage(logo, x, cy - r, r * 2, r * 2);
    ctx.restore();
    x += r * 2 + 16;
  }
  ctx.textBaseline = "middle";
  espaciado(ctx, 3);
  ctx.font = `700 24px ${SANS}`;
  ctx.fillStyle = BLANCO;
  ctx.fillText("EARTH PARK", x, cy - 13);
  espaciado(ctx, 1);
  ctx.font = `500 20px ${TEXTO}`;
  ctx.fillStyle = TENUE;
  ctx.fillText("Macanal · Valle de Tenza", x, cy + 15);
  espaciado(ctx, 0);
}

function dibujarPie(ctx, ultima) {
  ctx.textBaseline = "middle";
  const y = ALTO - 70;
  ctx.font = `500 24px ${TEXTO}`;
  ctx.fillStyle = TENUE;
  ctx.fillText("@earthpark.co", PAD, y);
  if (!ultima) {
    espaciado(ctx, 3);
    ctx.font = `700 22px ${SANS}`;
    const txt = "DESLIZA";
    const w = ctx.measureText(txt).width;
    const x = ANCHO - PAD - w - 64;
    ctx.fillStyle = ACENTO;
    ctx.fillText(txt, x, y);
    espaciado(ctx, 0);
    ctx.strokeStyle = ACENTO; ctx.lineWidth = 3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(ANCHO - PAD - 50, y); ctx.lineTo(ANCHO - PAD, y);
    ctx.moveTo(ANCHO - PAD - 12, y - 10); ctx.lineTo(ANCHO - PAD, y); ctx.lineTo(ANCHO - PAD - 12, y + 10); ctx.stroke();
  }
}

// Etiqueta: rayita + texto en mayúsculas con aire
function etiqueta(ctx, texto, x, y, centro = false) {
  if (!texto) return y;
  const t = String(texto).replace(/\*/g, "").toUpperCase();
  espaciado(ctx, 4);
  ctx.font = `700 24px ${SANS}`;
  const w = ctx.measureText(t).width;
  const total = w + 52;
  const x0 = centro ? x - total / 2 : x;
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 12;
  ctx.fillStyle = ACENTO;
  ctx.fillRect(x0, y + 11, 36, 4);
  ctx.textBaseline = "middle";
  ctx.fillText(t, x0 + 52, y + 13);
  ctx.shadowBlur = 0;
  espaciado(ctx, 0);
  return y + 26;
}

// Dato protagonista: "$543.000" grande + "por persona"
function medirDato(ctx, dato) {
  if (!dato?.valor) return null;
  espaciado(ctx, -2);
  ctx.font = `800 96px ${SANS}`;
  const w = ctx.measureText(String(dato.valor)).width;
  espaciado(ctx, 0);
  return { valor: String(dato.valor), detalle: dato.detalle ? String(dato.detalle) : "", w, alto: 100 };
}
function escribirDato(ctx, d, x, y, centro = false) {
  if (!d) return y;
  ctx.textBaseline = "alphabetic";
  ctx.font = `500 30px ${TEXTO}`;
  const wd = d.detalle ? ctx.measureText(d.detalle).width + 18 : 0;
  const x0 = centro ? x - (d.w + wd) / 2 : x;
  espaciado(ctx, -2);
  ctx.font = `800 96px ${SANS}`;
  ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = 20;
  ctx.fillStyle = ACENTO;
  ctx.fillText(d.valor, x0, y + 84);
  ctx.shadowBlur = 0;
  espaciado(ctx, 0);
  if (d.detalle) {
    ctx.font = `500 30px ${TEXTO}`;
    ctx.fillStyle = SUAVE;
    ctx.fillText(d.detalle, x0 + d.w + 18, y + 84);
  }
  return y + d.alto;
}

function mariposa(ctx, img, x, y, tam, giro) {
  if (!img) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 18;
  ctx.drawImage(img, -tam / 2, -tam / 2, tam, (tam * img.height) / img.width);
  ctx.restore();
}

// Velo que oscurece desde un poco antes de donde empieza el texto: se lee sobre cualquier foto
function velo(ctx, yTexto) {
  const ini = Math.max(0, yTexto - 260);
  const g = ctx.createLinearGradient(0, ini, 0, ALTO);
  g.addColorStop(0, "rgba(3,12,4,0)");
  g.addColorStop(Math.min(0.95, (yTexto - ini) / (ALTO - ini)), "rgba(3,12,4,0.62)");
  g.addColorStop(1, "rgba(3,12,4,0.92)");
  ctx.fillStyle = g;
  ctx.fillRect(0, ini, ANCHO, ALTO - ini);
}

/* ─── Slides ──────────────────────────────────────────────── */

const LIMITE = ALTO - 128; // el texto termina encima del pie

const estiloTitulo = (tamaño, minTamaño, maxLineas) => ({ peso: 800, familia: SANS, tamaño, minTamaño, maxLineas, inter: 1.04, espacio: -1.5, serifResaltado: true });
const estiloTexto = (maxLineas, maxW = MAX_W) => ({ peso: 400, familia: TEXTO, tamaño: 36, minTamaño: 28, maxLineas, inter: 1.38, maxW });

function slidePortada(ctx, s, mar) {
  const titulo = medir(ctx, s.titulo, estiloTitulo(118, 70, 4));
  const texto = s.texto ? medir(ctx, s.texto, estiloTexto(3, MAX_W - 80)) : null;
  const dato = medirDato(ctx, s.dato);
  const alto = (s.etiqueta ? 56 : 0) + altoDe(titulo) + (dato ? 24 + dato.alto : 0) + (texto ? 30 + altoDe(texto) : 0);
  let y = LIMITE - alto;
  velo(ctx, y);
  mariposa(ctx, mar, ANCHO - PAD - 70, Math.max(250, y - 90), 150, -0.28);
  if (s.etiqueta) y = etiqueta(ctx, s.etiqueta, PAD, y) + 30;
  y = escribir(ctx, titulo, PAD, y);
  if (dato) y = escribirDato(ctx, dato, PAD, y + 24);
  if (texto) escribir(ctx, texto, PAD, y + 30, { color: SUAVE });
}

function slideContenido(ctx, s) {
  const items = (s.items || []).filter(Boolean).slice(0, 5);
  const titulo = medir(ctx, s.titulo, estiloTitulo(86, 54, 3));
  const dato = medirDato(ctx, s.dato);
  const texto = s.texto ? medir(ctx, s.texto, estiloTexto(items.length ? 2 : 5)) : null;

  // Lista numerada en un panel translúcido
  const anchoItem = MAX_W - 150;
  const filas = items.map((it) => medir(ctx, it, { peso: 500, familia: TEXTO, tamaño: 34, minTamaño: 27, maxLineas: 2, inter: 1.28, maxW: anchoItem }));
  const sep = 26;
  const altoPanel = items.length ? filas.reduce((a, f) => a + Math.max(altoDe(f), 40), 0) + sep * (filas.length - 1) + 64 : 0;

  const alto = (s.etiqueta ? 56 : 0) + altoDe(titulo) + (dato ? 20 + dato.alto : 0) + (texto ? 24 + altoDe(texto) : 0) + (items.length ? 36 + altoPanel : 0);
  let y = Math.max(200, LIMITE - alto);
  velo(ctx, y);
  if (s.etiqueta) y = etiqueta(ctx, s.etiqueta, PAD, y) + 30;
  y = escribir(ctx, titulo, PAD, y);
  if (dato) y = escribirDato(ctx, dato, PAD, y + 20);
  if (texto) y = escribir(ctx, texto, PAD, y + 24, { color: SUAVE });
  if (items.length) {
    y += 36;
    rectRedondo(ctx, PAD - 28, y, MAX_W + 56, altoPanel, 30);
    ctx.fillStyle = "rgba(4,14,6,0.55)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.10)"; ctx.lineWidth = 2; ctx.stroke();
    let fy = y + 32;
    filas.forEach((f, i) => {
      const alto = Math.max(altoDe(f), 40);
      espaciado(ctx, 1);
      ctx.font = `800 30px ${SANS}`;
      ctx.fillStyle = ACENTO;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(String(i + 1).padStart(2, "0"), PAD + 6, fy + (alto - altoDe(f)) / 2 + f.tamaño * 0.95);
      espaciado(ctx, 0);
      escribir(ctx, f, PAD + 82, fy + (alto - altoDe(f)) / 2);
      fy += alto;
      if (i < filas.length - 1) {
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(PAD + 82, fy + sep / 2, MAX_W - 110, 2);
        fy += sep;
      }
    });
  }
}

function slideCta(ctx, s, extra, mar) {
  const cx = ANCHO / 2;
  const titulo = medir(ctx, s.titulo, estiloTitulo(96, 58, 4));
  const texto = s.texto ? medir(ctx, s.texto, estiloTexto(3, MAX_W - 60)) : null;
  const dato = medirDato(ctx, s.dato);
  const palabra = extra?.palabra_comentar;
  const boton = s.boton || (palabra ? `Comenta ${String(palabra).toUpperCase()}` : "");
  const altoBoton = boton ? 112 : 0;
  const alto = 170 + (s.etiqueta ? 56 : 0) + altoDe(titulo) + (dato ? 24 + dato.alto : 0) + (texto ? 30 + altoDe(texto) : 0) + (boton ? 56 + altoBoton : 0);
  let y = Math.max(190, (ALTO - alto) / 2 + 10);
  mariposa(ctx, mar, cx, y + 50, 120, -0.12);
  y += 170;
  if (s.etiqueta) y = etiqueta(ctx, s.etiqueta, cx, y, true) + 30;
  y = escribir(ctx, titulo, cx, y, { centro: true });
  if (dato) y = escribirDato(ctx, dato, cx, y + 24, true);
  if (texto) y = escribir(ctx, texto, cx, y + 30, { color: SUAVE, centro: true });
  if (boton) {
    y += 56;
    let t = 44;
    ctx.font = `700 ${t}px ${SANS}`;
    while (ctx.measureText(boton).width > MAX_W - 120 && t > 28) { t -= 2; ctx.font = `700 ${t}px ${SANS}`; }
    const w = ctx.measureText(boton).width + 110;
    rectRedondo(ctx, cx - w / 2, y, w, altoBoton, altoBoton / 2);
    ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 24;
    ctx.fillStyle = ACENTO;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = TEMA.fondo;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(boton, cx, y + altoBoton / 2 + 2);
    ctx.textAlign = "left";
  }
}

/**
 * Dibuja una slide y devuelve el canvas.
 * extra = { palabra_comentar, color } del carrusel completo.
 */
export async function renderizarSlide(slide, indice, total, imagen, extra) {
  await cargarFuentes();
  const [logo, mar] = await Promise.all([cargarLogo(), cargarMariposa()]);
  const canvas = document.createElement("canvas");
  canvas.width = ANCHO;
  canvas.height = ALTO;
  const ctx = canvas.getContext("2d");
  TEMA = TEMAS[extra?.color] || TEMAS.bosque;
  ACENTO = TEMA.acento;

  const ultima = indice === total - 1;
  const tipo = slide.tipo === "cta" || (ultima && slide.tipo !== "portada") ? "cta" : (indice === 0 ? "portada" : slide.tipo);

  dibujarFondo(ctx, imagen, tipo);
  dibujarCabecera(ctx, logo, indice, total);
  if (tipo === "portada") slidePortada(ctx, slide, mar);
  else if (tipo === "cta") slideCta(ctx, slide, extra, mar);
  else slideContenido(ctx, slide);
  dibujarPie(ctx, ultima);
  return canvas;
}

export const canvasABlob = (canvas) =>
  new Promise((resolve) => canvas.toBlob(resolve, "image/png"));

// Portada de los Reels: sin portada, Instagram usa el primer cuadro del video y puede salir en negro.
// Aquí se saca un buen cuadro del video (o se usa una foto), se le pone título y se entrega en JPEG 9:16.
export const PORTADA = { ancho: 1080, alto: 1920 };
const CUANTOS = 8;

/** Segundos del video que se ofrecen como portada (sin el arranque ni la salida a negro). */
export function segundosCandidatos(duracion, n = CUANTOS) {
  if (!(duracion > 0)) return [0];
  const ini = Math.min(0.8, duracion * 0.1), fin = Math.max(ini, duracion - Math.min(1.2, duracion * 0.15));
  return Array.from({ length: n }, (_, i) => ini + ((fin - ini) * i) / Math.max(1, n - 1));
}

const luz = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

/** Qué tanto llama la atención un cuadro (RGBA): luz, contraste y color. Un cuadro casi negro o casi blanco da 0. */
export function puntuarCuadro(datos) {
  const n = datos.length / 4;
  if (!n) return 0;
  let suma = 0, suma2 = 0, color = 0;
  for (let i = 0; i < datos.length; i += 4) {
    const l = luz(datos, i);
    suma += l; suma2 += l * l;
    color += Math.max(datos[i], datos[i + 1], datos[i + 2]) - Math.min(datos[i], datos[i + 1], datos[i + 2]);
  }
  const media = suma / n;
  if (media < 22 || media > 240) return 0;
  const contraste = Math.sqrt(Math.max(0, suma2 / n - media * media));
  const claridad = Math.min(1, media / 90);
  return (contraste + (color / n) * 0.6) * claridad;
}

/** Filas útiles de un cuadro con franjas negras arriba y abajo (formato documental): { y, h } en fracción del alto. */
export function sinFranjas(datos, ancho, alto) {
  const negra = (y) => {
    let claros = 0;
    for (let x = 0; x < ancho; x++) if (luz(datos, (y * ancho + x) * 4) > 14) claros++;
    return claros < ancho * 0.03;
  };
  let a = 0, b = alto - 1;
  while (a < alto && negra(a)) a++;
  // El logo del formato documental va dentro de la franja de abajo: se salta mirando desde el centro.
  const medio = Math.floor(alto / 2);
  let c = medio;
  while (c < alto && !negra(c)) c++;
  b = c - 1;
  if (a < alto * 0.08 || b > alto * 0.92 || b - a < alto * 0.4) return { y: 0, h: 1 };
  const margen = 2; // el borde comprimido de la franja no debe verse
  return { y: (a + margen) / alto, h: (b - a + 1 - margen * 2) / alto };
}

const espera = (el, evento, ms = 8000) => new Promise((ok, mal) => {
  const fin = (f, v) => { clearTimeout(reloj); el.removeEventListener(evento, bien); el.removeEventListener("error", error); f(v); };
  const bien = () => fin(ok), error = () => fin(mal, new Error("No se pudo leer el video"));
  const reloj = setTimeout(() => fin(mal, new Error("El video tardó demasiado en abrir")), ms);
  el.addEventListener(evento, bien); el.addEventListener("error", error);
});

async function abrirVideo(blob) {
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto";
  const url = URL.createObjectURL(blob);
  try {
    const listo = espera(v, "loadeddata", 20000);
    v.src = url; v.load?.();
    await listo;
  } catch (e) { URL.revokeObjectURL(url); throw e; }
  return { v, cerrar: () => { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); } };
}

async function cuadroEn(v, t) {
  if (Math.abs(v.currentTime - t) > 0.01) {
    const listo = espera(v, "seeked");
    v.currentTime = t;
    await listo;
  }
  const c = document.createElement("canvas");
  c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext("2d").drawImage(v, 0, 0);
  // Copia pequeña para medir sin gastar memoria
  const m = document.createElement("canvas");
  m.width = 90; m.height = Math.max(1, Math.round((90 * c.height) / c.width));
  const mx = m.getContext("2d", { willReadFrequently: true });
  mx.drawImage(c, 0, 0, m.width, m.height);
  const datos = mx.getImageData(0, 0, m.width, m.height).data;
  return { t, lienzo: c, puntos: puntuarCuadro(datos), zona: sinFranjas(datos, m.width, m.height) };
}

/** Cuadros candidatos del video y cuál es el mejor. */
export async function cuadrosDelVideo(blob) {
  const { v, cerrar } = await abrirVideo(blob);
  try {
    const cuadros = [];
    for (const t of segundosCandidatos(v.duration)) cuadros.push(await cuadroEn(v, t));
    return { cuadros, mejor: cuadros.reduce((m, c, i) => (c.puntos > cuadros[m].puntos ? i : m), 0) };
  } finally { cerrar(); }
}

/** Foto del celular o del computador como fuente de portada. */
export async function cuadroDeFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    const listo = espera(img, "load");
    img.src = url;
    await listo.catch(() => { throw new Error("No se pudo abrir esa foto. Usa JPG o PNG."); });
    // Las fotos de celular pesan mucho: basta con el doble de la portada
    const k = Math.min(1, (PORTADA.alto * 1.5) / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return { t: null, lienzo: c, puntos: 1, zona: { y: 0, h: 1 } };
  } finally { URL.revokeObjectURL(url); }
}

/** Parte el título en líneas que quepan en maxAncho, sin dejar una palabra suelta al final. medir(texto) → ancho en px. */
export function partirTitulo(texto, medir, maxAncho) {
  let mejor = llenarLineas(texto, medir, maxAncho);
  const n = mejor.length;
  // Se angosta el renglón mientras no salga una línea de más: así las líneas quedan parejas
  for (let k = 0.95; n > 1 && k > 0.5; k -= 0.05) {
    const l = llenarLineas(texto, medir, maxAncho * k);
    if (l.length > n || l.some((x) => medir(x) > maxAncho * k)) break;
    mejor = l;
  }
  return mejor;
}

function llenarLineas(texto, medir, maxAncho) {
  const lineas = [];
  for (const w of String(texto || "").trim().split(/\s+/).filter(Boolean)) {
    const ult = lineas[lineas.length - 1];
    if (ult && medir(`${ult} ${w}`) <= maxAncho) lineas[lineas.length - 1] = `${ult} ${w}`;
    else lineas.push(w);
  }
  return lineas;
}

/**
 * Dibuja la portada en un lienzo 1080×1920.
 * El perfil de Instagram recorta la portada por arriba y por abajo: el título siempre queda en el cuadrado del centro.
 */
export async function dibujarPortada(canvas, cuadro, { titulo = "", lugar = "abajo" } = {}) {
  const { ancho: W, alto: H } = PORTADA;
  try { await document.fonts.load(`110px "Bree Serif"`); } catch { /* fuente del sistema */ }
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#12301d"; ctx.fillRect(0, 0, W, H);
  if (cuadro) {
    const { lienzo, zona } = cuadro;
    const sy = zona.y * lienzo.height, sh = zona.h * lienzo.height, sw = lienzo.width;
    const k = Math.max(W / sw, H / sh);
    const cw = W / k, ch = H / k;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(lienzo, (sw - cw) / 2, sy + (sh - ch) / 2, cw, ch, 0, 0, W, H);
  }
  const texto = titulo.trim();
  if (!texto) return canvas;

  const seguro = { arriba: (H - W) / 2 + 60, abajo: (H + W) / 2 - 60 };
  let tam = 128, lineas;
  do {
    ctx.font = `${tam}px "Bree Serif", Georgia, serif`;
    lineas = partirTitulo(texto, (s) => ctx.measureText(s).width, W - 160);
    if (lineas.length <= 3 && lineas.every((l) => ctx.measureText(l).width <= W - 160)) break;
    tam -= 6;
  } while (tam > 60);
  const alto = lineas.length * tam * 1.08;
  const y0 = lugar === "arriba" ? seguro.arriba : seguro.abajo - alto;
  // Sombra suave detrás del título para que se lea sobre cualquier imagen
  const g = lugar === "arriba" ? ctx.createLinearGradient(0, y0 + alto + 260, 0, y0 - 40) : ctx.createLinearGradient(0, y0 - 300, 0, y0 + 80);
  g.addColorStop(0, "rgba(6,24,14,0)"); g.addColorStop(1, "rgba(6,24,14,0.78)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#a3e635"; ctx.fillRect(80, y0 - 34, 130, 12);
  ctx.font = `${tam}px "Bree Serif", Georgia, serif`;
  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffffff";
  lineas.forEach((l, i) => ctx.fillText(l, 80, y0 + i * tam * 1.08));
  ctx.shadowBlur = 0;
  return canvas;
}

export const aJpegPortada = (canvas) => new Promise((ok, mal) =>
  canvas.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo crear la portada"))), "image/jpeg", 0.9));

/** Portada sin intervención: el mejor cuadro del video, sin título. Devuelve null si todos los cuadros están en negro. */
export async function portadaAutomatica(blob) {
  const { cuadros, mejor } = await cuadrosDelVideo(blob);
  if (!cuadros[mejor]?.puntos) return null;
  return aJpegPortada(await dibujarPortada(document.createElement("canvas"), cuadros[mejor]));
}

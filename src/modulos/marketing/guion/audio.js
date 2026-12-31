// Pista de audio del video: la locución de cada escena, el audio original de los videos que lo tengan
// activado (baja mientras habla el narrador) y la música de fondo (si se cargó), que baja sola
// mientras suena cualquiera de los dos y se desvanece al final.
import { decodificar, contextoAudio } from "../animado/voz";
import { RETRASO_VOZ, FUNDIDO, tramosAudio, unirTramos } from "./linea";

/** Baja el volumen `p` de `alto` a `bajo` durante los tramos (ya unidos y en orden). */
function bajarEn(p, tramos, alto, bajo) {
  for (const [a, b] of tramos) {
    p.setTargetAtTime(bajo, Math.max(0, a - 0.25), 0.12);
    p.setTargetAtTime(alto, b + 0.15, 0.25);
  }
}

/** Audio original de un video ya cargado ({ el, dur }). Se lee una sola vez. */
export function audioDeVideo(v) {
  if (!v.audio) {
    v.audio = fetch(v.el.src).then((r) => r.arrayBuffer()).then((d) => contextoAudio().decodeAudioData(d));
    v.audio.catch(() => { v.audio = null; });
  }
  return v.audio;
}

export async function mezclar(linea, musica = null, volumen = 0.35, videos = new Map()) {
  const sr = 48000;
  const total = linea.total + 0.3;
  const off = new OfflineAudioContext(2, Math.ceil(total * sr), sr);

  const voces = off.createGain();
  voces.gain.value = 1;
  voces.connect(off.destination);
  const tramos = [];
  for (const e of linea.escenas) {
    if (!e.voz?.audio) continue;
    const buf = await decodificar(e.voz.audio);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(voces);
    const ini = e.inicio + RETRASO_VOZ;
    src.start(ini);
    tramos.push([ini, ini + buf.duration]);
  }

  const narrador = unirTramos(tramos);
  const originales = tramosAudio(linea);
  for (const o of originales) {
    const v = videos.get(o.ref);
    if (!v?.el) throw new Error("Un video con audio original todavía no ha cargado. Espera un momento o vuelve a agregarlo.");
    let buf;
    try { buf = await audioDeVideo(v); } catch { throw new Error("No se pudo leer el audio original de un video. Abre su tramo y quita la casilla, o vuelve a agregarlo."); }
    const dur = Math.min(o.dur, buf.duration - o.desde);
    if (dur <= 0.05) continue;
    const src = off.createBufferSource();
    src.buffer = buf;
    const borde = off.createGain(); // entrada y salida suaves
    borde.gain.setValueAtTime(0, o.inicio);
    borde.gain.linearRampToValueAtTime(1, o.inicio + 0.05);
    const salida = Math.min(FUNDIDO, dur / 3);
    borde.gain.setValueAtTime(1, o.inicio + dur - salida);
    borde.gain.linearRampToValueAtTime(0, o.inicio + dur);
    const nivel = off.createGain();
    nivel.gain.setValueAtTime(o.volumen, 0);
    bajarEn(nivel.gain, narrador, o.volumen, o.volumen * 0.2);
    src.connect(borde).connect(nivel).connect(off.destination);
    src.start(o.inicio, o.desde, dur);
    tramos.push([o.inicio, o.inicio + dur]);
  }

  if (musica) {
    const hablado = unirTramos(tramos);
    const src = off.createBufferSource();
    src.buffer = musica;
    src.loop = musica.duration < total;
    const g = off.createGain();
    const v = Math.max(0, Math.min(1, volumen));
    const bajo = v * 0.35; // mientras habla el narrador o suena un video
    const p = g.gain;
    p.setValueAtTime(0, 0);
    p.linearRampToValueAtTime(hablado.length && hablado[0][0] < 1.2 ? bajo : v, 1.0);
    bajarEn(p, hablado, v, bajo);
    p.setTargetAtTime(0, Math.max(0, linea.total - 1.6), 0.45);
    src.connect(g).connect(off.destination);
    src.start(0);
  }

  return off.startRendering();
}

/** Lee un archivo de música (MP3, M4A, WAV) del equipo. */
export async function leerMusica(archivo) {
  const datos = await archivo.arrayBuffer();
  return contextoAudio().decodeAudioData(datos);
}

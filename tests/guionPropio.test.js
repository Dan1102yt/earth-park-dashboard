import { describe, it, expect } from "vitest";
import { aSegundos, aReloj, armarLinea, vozVigente, indiceEn, gruposDePalabras, RETRASO_VOZ, COLA_VOZ } from "../src/modulos/marketing/guion/linea";
import { PROMO_HOLLYWOOD } from "../src/modulos/marketing/guion/plantillas";

describe("video con guion propio", () => {
  it("lee tiempos", () => {
    expect(aSegundos("00:06")).toBe(6);
    expect(aSegundos("1:05")).toBe(65);
    expect(aSegundos("7")).toBe(7);
    expect(aReloj(45)).toBe("00:45");
  });

  it("respeta los tiempos del guion cuando no hay voz: 45 s", () => {
    const l = armarLinea(PROMO_HOLLYWOOD);
    expect(l.total).toBe(45);
    expect(l.escenas.map((e) => e.inicio)).toEqual([0, 6, 14, 22, 30, 38]);
    expect(l.planos).toHaveLength(11);
    expect(l.planos[1]).toMatchObject({ escena: 0, inicio: 3, duracion: 3 });
  });

  it("alarga la escena si la voz no cabe y corre las siguientes", () => {
    const voces = [{ dur: 7 }];
    const l = armarLinea(PROMO_HOLLYWOOD, voces);
    expect(l.escenas[0].duracion).toBeCloseTo(7 + RETRASO_VOZ + COLA_VOZ);
    expect(l.escenas[1].inicio).toBeCloseTo(l.escenas[0].duracion);
  });

  it("la voz deja de servir si cambia el texto o la voz", () => {
    const e = { locucion: "Hola" };
    expect(vozVigente(e, { texto: "Hola", voiceId: "a" }, "a")).toBeTruthy();
    expect(vozVigente(e, { texto: "Hola", voiceId: "a" }, "b")).toBeNull();
    expect(vozVigente({ locucion: "Chao" }, { texto: "Hola", voiceId: "a" }, "a")).toBeNull();
  });

  it("encuentra la escena en pantalla y arma subtítulos", () => {
    const l = armarLinea(PROMO_HOLLYWOOD);
    expect(indiceEn(l.escenas, 15)).toBe(2);
    const g = gruposDePalabras([{ w: "Hola,", ini: 0, fin: 0.3 }, { w: "bienvenido", ini: 0.3, fin: 0.8 }], 6);
    expect(g).toHaveLength(2);
  });
});

import { tiempoEnClip, revisarTramo, normalizarMedio } from "../src/modulos/marketing/guion/linea";

describe("videos en las escenas", () => {
  const proyecto = { escenas: [{ desde: "00:00", hasta: "00:08", fotos: [{ tipo: "video", ref: "v.mp4", inicio: 12, dur: 30 }] }] };

  it("el plano de video usa el tramo elegido y dura lo que pide la escena", () => {
    const l = armarLinea(proyecto);
    const p = l.planos[0];
    expect(p.video.ref).toBe("v.mp4");
    expect(p.duracion).toBe(8);
    expect(tiempoEnClip(p, 0)).toBe(12);
    expect(tiempoEnClip(p, 5)).toBe(17);
    expect(tiempoEnClip(p, 8)).toBe(20);
  });

  it("si el clip no alcanza, va más lento y luego se congela", () => {
    const l = armarLinea({ escenas: [{ desde: 0, hasta: 8, fotos: [{ tipo: "video", ref: "c.mp4", inicio: 0, dur: 4 }] }] });
    const p = l.planos[0];
    expect(tiempoEnClip(p, 4)).toBeCloseTo(2.8); // 0,7x
    expect(tiempoEnClip(p, 8)).toBeCloseTo(3.95); // congelado al final
    expect(revisarTramo(4, 0, 8)).toEqual({ alcanza: false, falta: 4 });
    expect(revisarTramo(30, 12, 8).alcanza).toBe(true);
  });

  it("fotos y videos se mezclan en una escena", () => {
    const l = armarLinea({ escenas: [{ desde: 0, hasta: 9, fotos: ["a.jpg", { tipo: "video", ref: "v.mp4", inicio: 2, dur: 20 }] }] });
    expect(l.planos.map((p) => [p.foto, p.video?.ref ?? null, p.duracion])).toEqual([["a.jpg", null, 4.5], [null, "v.mp4", 4.5]]);
    expect(normalizarMedio("x.jpg")).toEqual({ tipo: "foto", ref: "x.jpg" });
  });
});

import { yTexto, ySubtitulos } from "../src/modulos/marketing/guion/motorGuion";

describe("posición de textos", () => {
  const V = { W: 1080, H: 1920, tam: 76 };
  it("arriba, centro y abajo quedan en orden y dentro de la zona segura", () => {
    const a = yTexto({ ...V, pos: "arriba" });
    const c = yTexto({ ...V, pos: "centro" });
    const b = yTexto({ ...V, pos: "abajo" });
    expect(a).toBeLessThan(c);
    expect(c).toBeLessThan(b);
    expect(a - 76).toBeGreaterThan(250);   // no lo tapa el nombre de la cuenta
    expect(b).toBeLessThan(1920 - 340);    // no lo tapan los botones
  });
  it("arriba y abajo quedan cerca de los bordes, no casi centrados", () => {
    expect(yTexto({ ...V, pos: "arriba" })).toBeLessThan(1920 * 0.2);
    expect(yTexto({ ...V, pos: "abajo" })).toBeGreaterThan(1920 * 0.75);
    expect(yTexto({ W: 1920, H: 1080, tam: 66, pos: "arriba" })).toBeLessThan(1080 * 0.2);
    expect(yTexto({ W: 1920, H: 1080, tam: 66, pos: "abajo" })).toBeGreaterThan(1080 * 0.75);
  });
  it("con varias líneas abajo, la última sigue en el mismo sitio", () => {
    const una = yTexto({ ...V, pos: "abajo", lineas: 1 });
    const tres = yTexto({ ...V, pos: "abajo", lineas: 3 });
    expect(tres + 2 * 76 * 1.12).toBeCloseTo(una);
  });
  it("si los subtítulos van abajo, el texto de abajo sube y no se monta", () => {
    const conSubs = yTexto({ ...V, pos: "abajo", posSubs: "abajo", conSubs: true });
    expect(conSubs).toBeLessThan(yTexto({ ...V, pos: "abajo" }));
    expect(conSubs + 20).toBeLessThan(ySubtitulos({ W: 1080, H: 1920, posSubs: "abajo" }) - 46 - 6); // descendentes vs. caja del subtítulo
  });
  it("si los subtítulos van arriba, el texto de arriba baja", () => {
    expect(yTexto({ ...V, pos: "arriba", posSubs: "arriba", conSubs: true })).toBeGreaterThan(yTexto({ ...V, pos: "arriba" }));
    expect(ySubtitulos({ W: 1080, H: 1920, posSubs: "arriba" })).toBeLessThan(ySubtitulos({ W: 1080, H: 1920, posSubs: "abajo" }));
  });
});

import { insertarEscena } from "../src/modulos/marketing/guion/linea";

describe("insertar escena entre escenas", () => {
  const base = [
    { desde: "00:00", hasta: "00:05", texto: "a" },
    { desde: "00:05", hasta: "00:12", texto: "b" },
  ];
  it("queda en medio, arranca donde terminaba la anterior y corre las siguientes", () => {
    const r = insertarEscena(base, 1);
    expect(r.map((e) => e.texto)).toEqual(["a", "", "b"]);
    expect(r[1]).toMatchObject({ desde: "00:05", hasta: "00:11" });
    expect(r[2]).toMatchObject({ desde: "00:11", hasta: "00:18" });
    expect(base[1].desde).toBe("00:05"); // no cambia el original
  });
  it("también al inicio y al final", () => {
    expect(insertarEscena(base, 0).map((e) => e.texto)).toEqual(["", "a", "b"]);
    expect(insertarEscena(base, 2)[2]).toMatchObject({ desde: "00:12", hasta: "00:18" });
  });
});

import { velocidadClip, tramosAudio, unirTramos } from "../src/modulos/marketing/guion/linea";

describe("audio original de los videos", () => {
  const clip = (x) => ({ tipo: "video", ref: "v.mp4", inicio: 2, dur: 30, ...x });
  const linea = (...escenas) => armarLinea({ escenas: escenas.map((fotos, i) => ({ desde: i * 6, hasta: i * 6 + 6, fotos })) });

  it("solo suena si se activó, y desde el tramo elegido", () => {
    expect(tramosAudio(linea([clip()]))).toEqual([]);
    expect(tramosAudio(linea([clip()], [clip({ audio: true })]))).toEqual([{ ref: "v.mp4", desde: 2, inicio: 6, dur: 6, volumen: 1 }]);
  });

  it("sigue durante el fundido con la toma siguiente, sin pasarse del final del clip", () => {
    expect(tramosAudio(linea([clip({ audio: true, volumen: 0.5 })], ["f.jpg"]))[0]).toMatchObject({ dur: 6.45, volumen: 0.5 });
    expect(tramosAudio(linea([clip({ audio: true, dur: 5 })], ["f.jpg"]))[0].dur).toBe(3);
  });

  it("con audio no se pone lento: va a velocidad normal y se congela", () => {
    const con = linea([clip({ audio: true, inicio: 0, dur: 4 })]).planos[0];
    const sin = linea([clip({ inicio: 0, dur: 4 })]).planos[0];
    expect(velocidadClip(con)).toBe(1);
    expect(velocidadClip(sin)).toBe(0.7);
    expect(tiempoEnClip(con, 3)).toBe(3);
    expect(tiempoEnClip(con, 6)).toBeCloseTo(3.95);
  });

  it("une los tramos seguidos para bajar la música una sola vez", () => {
    expect(unirTramos([[6, 9], [0, 3], [3.2, 5], [1, 2]])).toEqual([[0, 5], [6, 9]]);
  });
});

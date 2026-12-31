import { describe, it, expect } from "vitest";
import { cineAGuion, respetarGancho, estaVacio } from "../src/modulos/marketing/guion/desdePlan";
import { promptGuionDelPlan } from "../src/modulos/marketing/guion/guionPrompt";
import { promptCine, sinVideoIA } from "../src/modulos/marketing/cine/cinePrompt";
import { armarLinea } from "../src/modulos/marketing/guion/linea";
import { PROYECTO_VACIO, PROMO_HOLLYWOOD } from "../src/modulos/marketing/guion/plantillas";

const cine = {
  titulo: "El embalse", caption: "Mira esto", hashtags: ["#macanal"],
  escenas: [
    { narracion: "El agua *cambia* de color", visual: { modo: "video", prompt: "green lake", fotograma_url: "https://x/ia.jpg" } },
    { narracion: "Y aquí lo ves", visual: { modo: "foto", categoria_foto: "EMBALSE", fotograma_url: "https://x/real.jpg" } },
  ],
  cta: { palabra: "EMBALSE", texto: "Comenta EMBALSE", narracion: "Comenta embalse y te cuento" },
};

describe("producir con guion lo ya planeado", () => {
  it("pasa el guion de cine sin cambiar lo que se dice", () => {
    const g = cineAGuion(cine);
    expect(g.escenas.map((e) => e.locucion)).toEqual(["El agua cambia de color", "Y aquí lo ves", "Comenta embalse y te cuento"]);
    expect(g.escenas[2].cierre).toBe(true);
    expect(g).toMatchObject({ titulo: "El embalse", caption: "Mira esto", hashtags: ["#macanal"] });
    expect(armarLinea(g).total).toBe(12);
  });

  it("solo trae fotos reales, no imágenes IA", () => {
    expect(cineAGuion(cine).escenas.map((e) => e.fotos)).toEqual([[], ["https://x/real.jpg"], []]);
  });

  it("devuelve el gancho aprobado si la IA lo cambió", () => {
    const e = [{ locucion: "Otra cosa" }, { locucion: "Sigue" }];
    expect(respetarGancho(e, "Aquí volvieron las mariposas")[0].locucion).toBe("Aquí volvieron las mariposas");
    const igual = [{ locucion: "¡Aquí volvieron las mariposas!" }];
    expect(respetarGancho(igual, "Aquí volvieron las mariposas")).toBe(igual);
    expect(respetarGancho(e, "")).toBe(e);
  });

  it("el pedido a Mateo lleva tema, gancho y tomas del plan", () => {
    const p = promptGuionDelPlan({ tema: "Mariposa 88", propuesta: { gancho: "Tiene un número en el ala", tomas: [{ lugar: "Jardín", plano: "detalle", accion: "mariposa posada" }] } });
    expect(p).toContain("Mariposa 88");
    expect(p).toContain("Tiene un número en el ala");
    expect(p).toContain("Jardín (detalle): mariposa posada");
    expect(promptGuionDelPlan({ tema: "X", propuesta: null })).toContain("Tema: X");
  });

  it("reconoce un proyecto vacío", () => {
    expect(estaVacio(PROYECTO_VACIO)).toBe(true);
    expect(estaVacio(PROMO_HOLLYWOOD)).toBe(false);
  });
});

describe("escenas animadas con IA", () => {
  it("apagadas: el guion no pide video y ninguna escena queda para animar", () => {
    for (const dimension of ["doc", "2d", "3d"]) {
      const p = promptCine("x", { maxVideo: 0, dimension });
      expect(p).toContain('PROHIBIDO "video"');
      expect(p).not.toContain('"modo":"video"');
    }
    const g = sinVideoIA(cine);
    expect(g.escenas.map((e) => e.visual.modo)).toEqual(["imagen", "foto"]);
    expect(g.escenas[0].visual.camara).toBe("acercar");
  });

  it("encendidas: se piden las que Oscar elige", () => {
    expect(promptCine("x", { maxVideo: 2, dimension: "doc" })).toContain("SOLO en las 2 escenas");
  });
});

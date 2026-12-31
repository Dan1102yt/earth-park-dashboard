import { describe, it, expect } from "vitest";
import { segundosCandidatos, puntuarCuadro, sinFranjas, partirTitulo } from "../src/modulos/marketing/oficina/portada";

const lienzo = (w, h, color) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([...color(x, y), 255], (y * w + x) * 4);
  return d;
};

describe("portada de los Reels", () => {
  it("no ofrece el arranque ni la salida a negro", () => {
    const s = segundosCandidatos(40);
    expect(s).toHaveLength(8);
    expect(s[0]).toBeGreaterThan(0.35);
    expect(s.at(-1)).toBeLessThan(39.4);
    expect(segundosCandidatos(NaN)).toEqual([0]);
  });
  it("un cuadro negro nunca gana", () => {
    const negro = puntuarCuadro(lienzo(20, 20, () => [4, 4, 4]));
    const vivo = puntuarCuadro(lienzo(20, 20, (x) => (x % 2 ? [230, 140, 40] : [40, 90, 50])));
    expect(negro).toBe(0);
    expect(vivo).toBeGreaterThan(20);
  });
  it("quita las franjas negras del formato documental, aunque la de abajo tenga el logo", () => {
    const z = sinFranjas(lienzo(90, 160, (x, y) => {
      if (y > 145 && y < 153 && x > 40 && x < 50) return [255, 255, 255];
      return y >= 24 && y < 136 ? [120, 140, 90] : [0, 0, 0];
    }), 90, 160);
    expect(z.y).toBeCloseTo(26 / 160, 2);
    expect(z.h).toBeCloseTo(108 / 160, 2);
    expect(sinFranjas(lienzo(90, 160, () => [120, 140, 90]), 90, 160)).toEqual({ y: 0, h: 1 });
  });
  it("parte el título en líneas que caben", () => {
    expect(partirTitulo("Lleva el 88 en las alas", (s) => s.length, 12)).toEqual(["Lleva el 88", "en las alas"]);
    expect(partirTitulo("Así se despide el día", (s) => s.length, 18)).toEqual(["Así se despide", "el día"]);
    expect(partirTitulo("", (s) => s.length, 12)).toEqual([]);
  });
});

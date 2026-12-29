// node scripts/generar-colores.cjs → genera src/estilos/colores.css: escalas de Tailwind como variables "R G B" (oscuro = valores originales; claro = remapeo)
const path = require("path");
const root = process.argv[2] || path.join(__dirname, "..");
const colors = require(path.join(root, "node_modules/tailwindcss/colors"));
const fs = require("fs");
const K = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const rgb = (hex) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(" "); };
const emerald = { 50: "#f2f9eb", 100: "#e0f1cc", 200: "#c1e49a", 300: "#96d05e", 400: "#6aae35", 500: "#4d8e1e", 600: "#3e7218", 700: "#305812", 800: "#22400c", 900: "#162908", 950: "#0a1404" };
const sky = colors.sky;
const ESCALAS = { gray: colors.gray, emerald, lime: colors.lime, amber: colors.amber, red: colors.red, sky, green: colors.green, fuchsia: colors.fuchsia, pink: colors.pink, violet: colors.violet, yellow: colors.yellow, blue: colors.blue, rose: colors.rose, orange: colors.orange };
// Claro: los tonos de texto (200–400) bajan a 700–800 para tener contraste ≥ 4,5:1 sobre blanco; los de fondo oscuro (800–950) suben a tintes claros
const MAPA = { 50: 950, 100: 900, 200: 800, 300: 700, 400: 700, 500: 600, 600: 600, 700: 700, 800: 200, 900: 100, 950: 50 };
const MAPA_FUERTE = { ...MAPA, 200: 900, 300: 800, 400: 700, 500: 700 }; // lima, ámbar y amarillo: más oscuros
const FUERTES = ["lime", "amber", "yellow", "green", "orange"];
// Gris cálido para el modo claro (fondo crema, tarjetas blancas, texto tinta)
const GRIS_CLARO = { 50: "#12140f", 100: "#1a1d16", 200: "#262a21", 300: "#353a2f", 400: "#474c40", 500: "#5b6053", 600: "#73786a", 700: "#d6d2c4", 800: "#ebe7dc", 900: "#fdfcf8", 950: "#f6f3ea" };

let oscuro = [], claro = [];
for (const [nombre, esc] of Object.entries(ESCALAS)) {
  for (const k of K) {
    oscuro.push(`  --${nombre}-${k}: ${rgb(esc[k])};`);
    const v = nombre === "gray" ? GRIS_CLARO[k] : esc[(FUERTES.includes(nombre) ? MAPA_FUERTE : MAPA)[k]];
    claro.push(`  --${nombre}-${k}: ${rgb(v)};`);
  }
}
const css = `/* Generado: escalas de color como variables. Oscuro = valores originales de Tailwind (y el verde de la marca).
   Claro = remapeo con contraste ≥ 4,5:1. Para cambiarlo, edita scripts/generar-colores.cjs y córrelo con node; no se edita a mano. */
:root, [data-tema="oscuro"], .tema-fijo {
  --white: 255 255 255;
  --black: 0 0 0;
${oscuro.join("\n")}
}
[data-tema="claro"] {
  --white: 23 33 15;
  --black: 255 255 255;
${claro.join("\n")}
}
`;
fs.mkdirSync(path.join(root, "src/estilos"), { recursive: true });
fs.writeFileSync(path.join(root, "src/estilos/colores.css"), css);
console.log("ok", css.length);

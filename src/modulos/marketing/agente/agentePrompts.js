import { textoPlanesWeb } from "../../../configuracion/planesWeb";
import MARCA from "@cerebro/marca.md?raw";
import { GUIA_GANCHOS } from "./ganchos";

const PLANES_TXT = textoPlanesWeb();

// Lo que pide el usuario manda sobre el contexto general
const FIDELIDAD = `Si el pedido trae planes, precios o datos concretos, úsalos tal cual y no agregues planes, precios ni actividades que el pedido no mencione.`;

// El contexto de marca vive en cerebro/marca.md (ahí se edita). {{PLANES}} se llena con los planes vigentes.
export const SISTEMA_AGENTE = MARCA.replace("{{PLANES}}", PLANES_TXT).trim();

export const MODOS = {
  carrusel: {
    id: "carrusel",
    titulo: "Carrusel viral",
    descripcion: "6–8 slides guardables con hook, caption y hashtags.",
    placeholder: "Ej: Qué empacar para tu primer glamping en Boyacá",
    usaWeb: false,
    formato: "json",
    construirPrompt: (tema, ctx = {}) => `Crea un carrusel viral de Instagram para Earth Park sobre: ${tema || "un tema que tú elijas, de alto valor guardable"}.

${FIDELIDAD}

Reglas del carrusel:
1. Slide 1 = portada con un gancho PROFESIONAL siguiendo la guía de abajo. Da además 3 hooks alternativos con fórmulas distintas.
2. Entre 6 y 8 slides en total, una idea por slide, máximo 25 palabras por slide, con micro-cliffhangers entre slides.
3. Valor guardable (guías, listas, qué empacar, rutas, cuánto cuesta, errores). La marca es protagonista de la historia, no un anuncio.
4. Última slide: CTA (guardar, compartir o comentar una palabra).
5. En cada título, marca entre *asteriscos* de 1 a 3 palabras para resaltarlas (no más: el resaltado pierde fuerza si se abusa).
5b. Diseño con ritmo y sin saturar: títulos cortos y con fuerza (máximo 8 palabras), texto de apoyo de una o dos frases.
   - "etiqueta": 2 a 4 palabras en mayúsculas sostenidas que ubican la slide (ej. "PLAN 2 DÍAS · 1 NOCHE", "PASO 1"). Opcional.
   - "dato": cuando la slide tenga una cifra protagonista (precio, duración, número), ponla aparte: {"valor":"$543.000","detalle":"por persona"}. Opcional.
   - "items": máximo 4, de 2 a 7 palabras cada uno.
   - En la última slide, "boton": el texto del botón de acción (ej. "Escríbenos al 322 869 7438").
6. Cada slide lleva una imagen de fondo. Para cada una decide qué impacta más:
   - "drive": una foto REAL de Earth Park. Úsala siempre que la slide muestre el lugar, las cabañas, la comida, el embalse,
     las actividades o personas en el parque (nunca muestres el parque con imágenes inventadas: sería engañar al cliente).
   - "collage": 2 a 4 fotos REALES de Earth Park en una sola slide (ideal para "lo que vas a vivir", listas de
     actividades, antes/después o un resumen del plan). Pon la categoría en categoria_foto.
   - "ia": una imagen generada. Úsala para ideas que no son el parque: conceptos, emociones, metáforas, objetos
     (la ciudad con estrés, una maleta abierta, un reloj, una libreta, texturas de naturaleza en primer plano).
   Criterios de impacto:
   - Portada: la imagen que más detiene el scroll (contraste fuerte, sujeto claro, emoción).
   - Slides con lista o mucho texto: fondos limpios, con poco detalle, para que el texto se lea.
   - CTA: la escena real del parque que más provoque querer estar ahí (drive).
   ${ctx.categorias?.length ? `Si usas drive, pon en categoria_foto EXACTAMENTE uno de estos nombres: ${ctx.categorias.join(" | ")}.` : "Si usas drive, escribe en categoria_foto una palabra corta (paisaje, embalse, mariposas, cabañas, comida, personas, actividades)."}
   No repitas la misma categoría en dos slides seguidas si hay alternativas.
   Si usas ia, escribe prompt_ia EN INGLÉS: fotografía vertical realista, luz natural, paleta de verdes y tonos tierra,
   sujeto en la mitad superior, la mitad inferior más oscura y despejada para el texto, SIN texto, letras, logos ni marcas de agua.

${GUIA_GANCHOS}

Responde ÚNICAMENTE con un objeto JSON válido, sin texto antes ni después y sin bloques de código:
{"hooks_alternativos":["...","...","..."],"slides":[{"tipo":"portada|contenido|lista|cta","etiqueta":"...","titulo":"...","texto":"...","dato":{"valor":"...","detalle":"..."},"items":["..."],"boton":"... (solo en la última)","fondo":"drive|ia|collage","categoria_foto":"...","prompt_ia":"... (solo si fondo es ia)","foto":"qué debe mostrar el fondo, en una frase"}],"caption":"...","hashtags":["#..."],"palabra_comentar":"...","mejor_momento":"día y hora sugeridos"}
Usa comillas simples dentro de los textos si necesitas citar algo; nunca comillas dobles dentro de los valores.`,
  },

  historias: {
    id: "historias",
    titulo: "Historias para leads",
    descripcion: "Secuencia de 5–7 stories que termina en DM o WhatsApp.",
    placeholder: "Ej: Llenar cupos del puente festivo de noviembre",
    usaWeb: false,
    formato: "json",
    construirPrompt: (tema) => `Crea una secuencia de historias de Instagram para conseguir leads de Earth Park. Objetivo u oferta: ${tema || "reservas para la temporada de fin de año"}.
${FIDELIDAD}

Reglas:
1. Entre 5 y 7 historias con este arco: gancho → problema/deseo → valor → prueba social → oferta → CTA.
2. La primera historia lleva encuesta o quiz; incluye una caja de preguntas para resolver objeciones; la captura es con "escribe PALABRA por DM" o sticker de enlace a WhatsApp.
3. Máximo 20 palabras por historia. Urgencia real (cupos de temporada), nunca falsa.
4. La prueba social no se inventa: usa [PEDIR A HUÉSPED] donde haga falta.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto antes ni después y sin bloques de código:
{"palabraClave":"...","historias":[{"tipo":"gancho|problema|valor|prueba|oferta|cta","texto":"...","subtexto":"...","sticker":"encuesta|quiz|preguntas|enlace|ninguno — con el texto del sticker","foto":"foto sugerida"}],"respuesta_dm":"respuesta automática al DM","seguimientos":["mensaje de seguimiento 1","mensaje de seguimiento 2"],"destacada":"nombre de la historia destacada"}
Usa comillas simples dentro de los textos si necesitas citar algo; nunca comillas dobles dentro de los valores.`,
  },

  estrategia: {
    id: "estrategia",
    titulo: "Estrategia de marca",
    descripcion: "Referentes, gaps del mercado y contenidos top, con investigación web.",
    placeholder: "Ej: Enfócate en familias de Bogotá y en la temporada de diciembre",
    usaWeb: true,
    formato: "markdown",
    construirPrompt: (tema) => `Haz una estrategia de marca para Earth Park usando búsqueda web de los últimos 12 meses.${tema ? `\nEnfoque pedido: ${tema}` : ""}

Investiga: glampings y parques ecoturísticos de Boyacá, Cundinamarca y Colombia con buena presencia en redes; 2 o 3 referentes internacionales; tendencias de turismo de naturaleza y regenerativo; y contenidos virales del nicho.
No inventes cifras de seguidores ni vistas: si no puedes verificarlas, escribe "no verificado".

Entrega en Markdown con estos títulos (##):
## Resumen
## Referentes (5–8: qué hacen bien, formato estrella, debilidad, enlace)
## Gaps del mercado (3–5, con evidencia y cómo los aprovecha Earth Park)
## Contenidos top del nicho (6–10, cada uno con su versión Earth Park)
## Tendencias
## Posicionamiento (propuesta de valor, mensajes clave, tono, qué no hacer)
## Plan de 30 días
## Fuentes (lista de enlaces)`,
  },
};

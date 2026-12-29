# Servidor (Cloudflare Worker)

Archivo: `servidor/worker.js` · Worker: `earth-park-proxy`.

## Qué hace

| Ruta | Para qué |
|---|---|
| `/` (por defecto) | Habla con Claude (IA) sin exponer la clave |
| `/sheets/read`, `/sheets/write`, `/sheets/read-corprr` | Google Sheets |
| `/sheets/read-encuestas` | Respuestas de las encuestas de satisfacción (ver abajo) |
| `POST /encuestas/crear` | Crea el formulario de postvisita de una reserva (ver abajo) |
| `/drive/list`, `/drive/image` | Carpetas y fotos de Google Drive |
| `/image/generate` | Imágenes con IA (Gemini) |
| `/visual/video` | Clips de video con IA |
| `/tts`, `/tts/voices` | Voz (ElevenLabs) |
| `/tiktok/conectar`, `/tiktok/estado`, `/tiktok/borrador` | TikTok: manda borradores a la bandeja (ver `docs/tiktok.md`) |
| `/ig/estado`, `/ig/procesar`, `/ig/publicar-ahora` | Instagram (Lu). `/ig/estado` también da los seguidores para los indicadores de la Oficina. `/ig/kpis` trae los números de la competencia para Iván |

Además tiene un **cron cada 5 minutos** (Settings → Triggers) que publica lo programado.

## Secretos (Settings → Variables and Secrets)

`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `FB_TOKEN`, `SUPABASE_URL`, `SUPABASE_KEY`, la cuenta de servicio de Google, `ENCUESTAS_SHEET_ID` (variable, no secreto: el ID de la hoja de encuestas), y `ENCUESTAS_SCRIPT_URL` y `ENCUESTAS_SCRIPT_CLAVE` (secretos, para crear encuestas; ver abajo).

## Encuestas de satisfacción (`GET /sheets/read-encuestas`)

Lee la hoja "Earth Park – Respuestas de encuestas" (la crea el script de Google Forms, con una pestaña por plan: Pasadía, 2D1N y 3D2N) y devuelve:

```json
{ "pestañas": [{ "titulo": "Pasadía", "values": [["Marca temporal", "..."], ["..."]] }] }
```

La primera fila de cada pestaña son las preguntas. Las de cuadrícula llegan como `Pregunta [fila]`. La pantalla **Encuestas** (`/encuestas`) hace los cálculos en `src/modulos/encuestas/calculo.js`.

También lee los formularios que se diseñan a mano para cada grupo (preguntas sueltas de 1 a 5 o de 1 a 10, sin NPS):

- **Grupo y plan:** el nombre de la pestaña es el grupo (por ejemplo "Pasadía – Bomberos Tocancipá"). Si la pestaña no dice el plan, se busca en los encabezados ("Hollywood Boyacense" → Pasadía, "Conoce y descansa" → 2D1N, "Tesoros" → 3D2N).
- **Calificaciones:** cualquier columna cuyas respuestas sean todas números de 0 a 10. Es de 10 si el encabezado dice "1 a 10" o "0 a 10" o si alguna respuesta pasa de 5; si no, de 5. Para los rankings todo se pasa a 1–5.
- **Categorías:** "guía" → Equipo y guianza; alimentos, almuerzo, desayuno o cena → Comida; aliados, Macantour, minería, lancha, mirador, murales, cascada… → Aliados y recorridos externos; el resto → Experiencias Earth Park.
- **Textos:** "publicar en redes" → Testimonios para redes; "aliado <nombre>" → Comentarios para aliados; recomendaciones, sugerencias o mejorar → Qué mejorar (sin "Ninguna", "Todo bien"…); el resto → Comentarios.
- **Personas por grupo** (para la tasa de respuesta): se escriben en la pantalla y se guardan en Supabase, tabla `parametros`, clave `encuestas_grupos` (`{ "<pestaña>": personas }`).

Para conectarla:

1. Comparte la hoja como **lector** con el correo de la cuenta de servicio de Google (el mismo que ya lee las otras hojas).
2. En Cloudflare → Workers → `earth-park-proxy` → **Settings → Variables**, crea `ENCUESTAS_SHEET_ID` con el ID de la hoja (lo que va entre `/d/` y `/edit` en el enlace).

Si falta la variable, la ruta responde `500` con `{ "error": "Falta la variable ENCUESTAS_SHEET_ID…" }`. Como trae nombres y celulares, solo responde a peticiones del panel (GitHub Pages o `localhost`).

## Crear encuestas de postvisita (`POST /encuestas/crear`)

La pantalla **Postvisita** manda las preguntas de una reserva. El Worker se las pasa a un Apps Script de Google (`servidor/encuestas-apps-script.gs`), que crea el formulario, lo publica, lo conecta a la hoja de respuestas y devuelve:

```json
{ "url": "https://docs.google.com/forms/…/viewform", "url_editar": "…/edit", "pestaña": "2D1N – Familia Pérez 15 ene", "ya_existia": false }
```

- Si la reserva ya tenía encuesta, devuelve la misma (`ya_existia: true`): no se crean dos.
- Solo responde a peticiones desde `https://dan1102yt.github.io` (ni `localhost` ni otras páginas), porque crea archivos en tu Google Drive.
- Si algo falla, la pantalla muestra el error y deja pegar a mano el enlace de un formulario hecho en Google Forms.

Para conectarlo:

1. Entra a [script.google.com](https://script.google.com) con la cuenta dueña de la hoja de encuestas → **Nuevo proyecto**. Pega todo `servidor/encuestas-apps-script.gs` y guarda.
2. **Configuración del proyecto** (ícono de engranaje) → **Propiedades de la secuencia de comandos** → agrega `CLAVE` (una frase larga que inventes) y `HOJA_ID` (el ID de la hoja de encuestas, el mismo de `ENCUESTAS_SHEET_ID`).
3. **Implementar → Nueva implementación** → tipo **Aplicación web**. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier persona**. Autoriza los permisos que pide y copia la URL que termina en `/exec`.
4. En Cloudflare → Workers → `earth-park-proxy` → **Settings → Variables and Secrets**, crea dos secretos: `ENCUESTAS_SCRIPT_URL` (la URL `/exec`) y `ENCUESTAS_SCRIPT_CLAVE` (la misma `CLAVE`).

Si cambias el código del Apps Script, usa **Implementar → Administrar implementaciones → Editar → Versión nueva**, para que la URL no cambie.

## Actualizarlo

1. Abre Cloudflare → Workers → `earth-park-proxy` → **Edit code**.
2. Reemplaza todo con el contenido de `servidor/worker.js`.
3. Toca **Deploy**.

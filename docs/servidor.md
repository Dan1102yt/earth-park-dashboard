# Servidor (Cloudflare Worker)

Archivo: `servidor/worker.js` · Worker: `earth-park-proxy`.

## Qué hace

| Ruta | Para qué |
|---|---|
| `/` (por defecto) | Habla con Claude (IA) sin exponer la clave |
| `/sheets/read`, `/sheets/write`, `/sheets/read-corprr` | Google Sheets |
| `/sheets/read-encuestas` | Respuestas de las encuestas de satisfacción (ver abajo) |
| `/drive/list`, `/drive/image` | Carpetas y fotos de Google Drive |
| `/image/generate` | Imágenes con IA (Gemini) |
| `/visual/video` | Clips de video con IA |
| `/tts`, `/tts/voices` | Voz (ElevenLabs) |
| `/tiktok/conectar`, `/tiktok/estado`, `/tiktok/borrador` | TikTok: manda borradores a la bandeja (ver `docs/tiktok.md`) |
| `/ig/estado`, `/ig/procesar`, `/ig/publicar-ahora` | Instagram (Lu). `/ig/estado` también da los seguidores para los indicadores de la Oficina. `/ig/kpis` trae los números de la competencia para Iván |

Además tiene un **cron cada 5 minutos** (Settings → Triggers) que publica lo programado.

## Secretos (Settings → Variables and Secrets)

`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `FB_TOKEN`, `SUPABASE_URL`, `SUPABASE_KEY`, la cuenta de servicio de Google y `ENCUESTAS_SHEET_ID` (variable, no secreto: el ID de la hoja de encuestas).

## Encuestas de satisfacción (`GET /sheets/read-encuestas`)

Lee la hoja "Earth Park – Respuestas de encuestas" (la crea el script de Google Forms, con una pestaña por plan: Pasadía, 2D1N y 3D2N) y devuelve:

```json
{ "pestañas": [{ "titulo": "Pasadía", "values": [["Marca temporal", "..."], ["..."]] }] }
```

La primera fila de cada pestaña son las preguntas. Las de cuadrícula llegan como `Pregunta [fila]`. La pantalla **Encuestas** (`/encuestas`) hace los cálculos en `src/modulos/encuestas/calculo.js`.

Para conectarla:

1. Comparte la hoja como **lector** con el correo de la cuenta de servicio de Google (el mismo que ya lee las otras hojas).
2. En Cloudflare → Workers → `earth-park-proxy` → **Settings → Variables**, crea `ENCUESTAS_SHEET_ID` con el ID de la hoja (lo que va entre `/d/` y `/edit` en el enlace).

Si falta la variable, la ruta responde `500` con `{ "error": "Falta la variable ENCUESTAS_SHEET_ID…" }`. Como trae nombres y celulares, solo responde a peticiones del panel (GitHub Pages o `localhost`).

## Actualizarlo

1. Abre Cloudflare → Workers → `earth-park-proxy` → **Edit code**.
2. Reemplaza todo con el contenido de `servidor/worker.js`.
3. Toca **Deploy**.

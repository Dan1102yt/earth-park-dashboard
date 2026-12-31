export default {
  // Temporizador de Cloudflare (Triggers → Cron, ej. cada 5 minutos): publica lo programado y renueva el token
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      try { await procesarPublicaciones(env); } catch (e) { console.log("[ig] cola:", e.message); }
      try { await renovarTokenSiToca(env); } catch (e) { console.log("[ig] token:", e.message); }
    })());
  },

  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // ── TikTok (Lu): se manda como BORRADOR a la bandeja de TikTok; Oscar termina de publicar en la app ──
    // GET  /tiktok/conectar     → abre la autorización de TikTok (una sola vez)
    // GET  /tiktok/callback     → TikTok vuelve aquí con el permiso; se guarda en EP_KV
    // GET  /tiktok/estado       → ¿está conectado?
    // POST /tiktok/borrador     → {id} manda la publicación del plan a la bandeja de TikTok
    // GET  /tiktok/foto/<ruta>  → sirve las fotos del carrusel desde un prefijo verificado en TikTok
    if (path.startsWith("/tiktok/")) {
      const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const pagina = (titulo, texto) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;background:#071407;color:#e5efe0;padding:32px;text-align:center"><h2>${titulo}</h2><p>${texto}</p><p>Ya puedes cerrar esta pestaña y volver al panel.</p></body>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      try {
        if (path === "/tiktok/conectar") return Response.redirect(await tiktokUrlAutorizar(env, url.origin), 302);
        if (path === "/tiktok/callback") {
          if (url.searchParams.get("error")) return pagina("No se conectó TikTok", url.searchParams.get("error_description") || "Cancelaste el permiso.");
          await tiktokGuardarPermiso(env, url.origin, url.searchParams.get("code"), url.searchParams.get("state"));
          return pagina("✅ TikTok conectado", "Lu ya puede mandarte los videos a la bandeja de TikTok.");
        }
        if (path.startsWith("/tiktok/foto/")) return await tiktokFoto(env, path.slice("/tiktok/foto/".length));
        const origen = request.headers.get("Origin") || "";
        if (origen && !/^https:\/\/dan1102yt\.github\.io$|^http:\/\/localhost(:\d+)?$/.test(origen)) return json({ error: "Origen no permitido" }, 403);
        if (path === "/tiktok/estado") return json(await tiktokEstado(env));
        if (path === "/tiktok/borrador" && request.method === "POST") {
          const { id } = await request.json();
          if (!id) throw new Error("Falta el id de la publicación");
          const r = await sb(env, `contenido_plan?select=*&id=eq.${encodeURIComponent(id)}`);
          const [fila] = await r.json();
          if (!fila) throw new Error("No encontré esa publicación");
          return json(await tiktokBorrador(env, fila, url.origin));
        }
        return json({ error: "Ruta de TikTok desconocida" }, 404);
      } catch (err) {
        if (path === "/tiktok/callback") return pagina("No se conectó TikTok", err.message);
        return json({ error: err.message }, 400);
      }
    }

    // ── Postvisita: crear la encuesta de una reserva ─────
    // POST /encuestas/crear  → { reserva_id, titulo, pestaña, preguntas } crea (o devuelve, si ya existe) el formulario
    // con el Apps Script de servidor/encuestas-apps-script.gs. Secretos: ENCUESTAS_SCRIPT_URL y ENCUESTAS_SCRIPT_CLAVE.
    // Solo acepta el origen del panel (sin origen se rechaza) y la clave nunca llega al navegador.
    if (path === "/encuestas/crear") {
      const PANEL = "https://dan1102yt.github.io";
      const origen = request.headers.get("Origin") || "";
      const cors = { ...corsHeaders, "Access-Control-Allow-Origin": PANEL, "Vary": "Origin", "Content-Type": "application/json" };
      const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: cors });
      if (origen !== PANEL) return json({ error: "Origen no permitido" }, 403);
      if (request.method !== "POST") return json({ error: "Usa POST" }, 405);
      if (!env.ENCUESTAS_SCRIPT_URL || !env.ENCUESTAS_SCRIPT_CLAVE) return json({ error: "Faltan ENCUESTAS_SCRIPT_URL y ENCUESTAS_SCRIPT_CLAVE en Cloudflare (Worker → Settings → Variables and Secrets)." }, 500);
      try {
        const cuerpo = await request.json();
        if (!cuerpo?.reserva_id || !cuerpo?.pestaña || !Array.isArray(cuerpo?.preguntas)) return json({ error: "Faltan reserva_id, pestaña o preguntas" }, 400);
        // Apps Script responde con un 302 a script.googleusercontent.com: se sigue con GET (no se repite el POST)
        let r = await fetch(env.ENCUESTAS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ ...cuerpo, clave: env.ENCUESTAS_SCRIPT_CLAVE }),
          redirect: "manual",
        });
        for (let i = 0; i < 3 && [301, 302, 303, 307, 308].includes(r.status); i++) {
          const destino = r.headers.get("Location");
          if (!destino) break;
          r = await fetch(destino, { method: "GET", redirect: "manual" });
        }
        const texto = await r.text();
        let datos;
        try { datos = JSON.parse(texto); } catch { return json({ error: `El Apps Script no respondió JSON (${r.status}). Revisa que esté publicado como aplicación web.` }, 502); }
        if (datos.error) return json({ error: datos.error }, 400);
        return json({ url: datos.url, url_editar: datos.url_editar, pestaña: datos.pestaña, ya_existia: !!datos.ya_existia });
      } catch (err) {
        return json({ error: err.message }, 400);
      }
    }

    // ── Instagram (Lu, community manager) ────────────────
    // GET  /ig/estado            → cuenta conectada y cupo de publicaciones
    // POST /ig/publicar-ahora    → {id} publica ya una publicación del plan (lista o programada)
    // POST /ig/procesar          → revisa la cola (lo mismo que hace el temporizador cada 5 min)
    // POST /ig/kpis              → {usuarios:[...]} números de Earth Park y de otras cuentas profesionales (Iván)
    if (path.startsWith("/ig/")) {
      const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      try {
        const origen = request.headers.get("Origin") || "";
        if (origen && !/^https:\/\/dan1102yt\.github\.io$|^http:\/\/localhost(:\d+)?$/.test(origen)) return json({ error: "Origen no permitido" }, 403);
        if (path === "/ig/estado") return json(await igEstado(env));
        if (path === "/ig/procesar" && request.method === "POST") return json(await procesarPublicaciones(env));
        if (path === "/ig/kpis" && request.method === "POST") {
          const { usuarios = [] } = await request.json().catch(() => ({}));
          return json(await kpisRedes(env, usuarios));
        }
        if (path === "/ig/publicar-ahora" && request.method === "POST") {
          const { id } = await request.json();
          if (!id) throw new Error("Falta el id de la publicación");
          await sbActualizar(env, id, { estado: "programada", fecha_publicacion: new Date().toISOString(), error: null });
          return json(await procesarPublicaciones(env, id));
        }
        return json({ error: "Ruta de Instagram desconocida" }, 404);
      } catch (err) {
        return json({ error: err.message }, 400);
      }
    }

    // ── Ruta: Google Sheets lectura ──────────────────────
    if (path === "/sheets/read") {
      try {
        const token = await getGoogleToken(env);
        const sheetId = "1JQMrjOLf7cEq3cTOU2nzV_DtfV6Kna-Daid1YkP0N0g";

        // Leer hoja INGRESOS
        const ingUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/INGRESOS!A:Z`;
        const egUrl = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/EGRESOS!A:Z`;

        const [ingRes, egRes] = await Promise.all([
          fetch(ingUrl, { headers: { Authorization: `Bearer ${token}` } }),
          fetch(egUrl, { headers: { Authorization: `Bearer ${token}` } }),
        ]);

        const [ingData, egData] = await Promise.all([
          ingRes.json(),
          egRes.json(),
        ]);

        return new Response(JSON.stringify({
          ingresos: ingData.values || [],
          egresos: egData.values || [],
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Ruta: Google Sheets escritura ────────────────────
    if (path === "/sheets/write") {
      try {
        const body = await request.json();
        const token = await getGoogleToken(env);
        const sheetId = "1JQMrjOLf7cEq3cTOU2nzV_DtfV6Kna-Daid1YkP0N0g";
        const range = body.range || "INGRESOS!A:Z";

        const res = await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${range}:append?valueInputOption=USER_ENTERED`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              values: body.values,
            }),
          }
        );

        const data = await res.json();
        return new Response(JSON.stringify(data), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Ruta: Google Sheets lectura Corp R&R (solo lectura) ──
    if (path === "/sheets/read-corprr") {
      try {
        const token = await getGoogleToken(env);
        const sheetId = "1DGC8u3zE1McsgVhRaid2k6eVuitt4l5QiAY7P1nCK8Q";
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent("FLUJO DE CAJA!A:J")}`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        return new Response(JSON.stringify({
          values: data.values || [],
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Ruta: encuestas de satisfacción (Google Forms → hoja, una pestaña por plan) ──
    // El ID de la hoja va en la variable ENCUESTAS_SHEET_ID de Cloudflare, no en el código.
    // Trae nombres y celulares: solo responde al panel (mismo filtro de origen que /ig/).
    if (path === "/sheets/read-encuestas") {
      const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      try {
        const origen = request.headers.get("Origin") || "";
        if (origen && !/^https:\/\/dan1102yt\.github\.io$|^http:\/\/localhost(:\d+)?$/.test(origen)) return json({ error: "Origen no permitido" }, 403);
        const sheetId = env.ENCUESTAS_SHEET_ID;
        if (!sheetId) return json({ error: "Falta la variable ENCUESTAS_SHEET_ID en Cloudflare" }, 500);
        const token = await getGoogleToken(env);
        const auth = { headers: { Authorization: `Bearer ${token}` } };
        const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}`;

        const meta = await (await fetch(`${base}?fields=sheets.properties.title`, auth)).json();
        if (meta.error) throw new Error(meta.error.message || "No pude abrir la hoja de encuestas");
        const titulos = (meta.sheets || []).map((s) => s.properties.title);
        if (!titulos.length) return json({ pestañas: [] });

        const rangos = titulos.map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'`)}`).join("&");
        const datos = await (await fetch(`${base}/values:batchGet?${rangos}`, auth)).json();
        if (datos.error) throw new Error(datos.error.message || "No pude leer las respuestas");

        return json({
          pestañas: titulos.map((titulo, i) => ({ titulo, values: datos.valueRanges?.[i]?.values || [] })),
        });
      } catch (err) {
        return json({ error: err.message }, 500);
      }
    }

    // ── Ruta: Google Drive - listar archivos de una carpeta ──
    if (path === "/drive/list") {
      try {
        const folderId = url.searchParams.get("folderId");
        if (!folderId) throw new Error("Falta el parámetro folderId");

        const token = await getGoogleToken(env, "drive");
        const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
        const fields = encodeURIComponent("files(id,name,thumbnailLink,webContentLink,mimeType,size,videoMediaMetadata(durationMillis))");
        const driveUrl = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=1000`;

        const res = await fetch(driveUrl, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.error) throw new Error(JSON.stringify(data.error));

        return new Response(JSON.stringify({ files: data.files || [] }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Ruta: Google Drive - servir un video con CORS (Video con guion: usar clips de Drive) ──
    // Pasa el archivo tal cual (en streaming, sin guardarlo) y respeta "Range" para poder adelantar.
    if (path === "/drive/video") {
      try {
        const id = url.searchParams.get("id") || "";
        if (!/^[\w-]{10,}$/.test(id)) throw new Error("id inválido");
        const token = await getGoogleToken(env, "drive");
        const meta = await (await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=mimeType`,
          { headers: { Authorization: `Bearer ${token}` } })).json();
        if (meta.error) throw new Error(meta.error.message);
        if (!String(meta.mimeType || "").startsWith("video/")) throw new Error("No es un video");
        const cab = { Authorization: `Bearer ${token}` };
        const rango = request.headers.get("Range");
        if (rango) cab.Range = rango;
        const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: cab });
        if (!r.ok && r.status !== 206) throw new Error(`Drive ${r.status}`);
        const h = { ...corsHeaders, "Content-Type": r.headers.get("Content-Type") || meta.mimeType, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400" };
        for (const k of ["Content-Length", "Content-Range"]) if (r.headers.get(k)) h[k] = r.headers.get(k);
        return new Response(r.body, { status: r.status, headers: h });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Ruta: Google Drive - servir una imagen con CORS (para dibujarla en canvas) ──
    if (path === "/drive/image") {
      try {
        const id = url.searchParams.get("id") || "";
        if (!/^[\w-]{10,}$/.test(id)) throw new Error("id inválido");
        const token = await getGoogleToken(env, "drive");
        const auth = { headers: { Authorization: `Bearer ${token}` } };

        // Primero una versión reducida (miniatura grande, ~1600 px); si no hay, el archivo original.
        const meta = await (await fetch(
          `https://www.googleapis.com/drive/v3/files/${id}?fields=mimeType,thumbnailLink`, auth)).json();
        if (meta.error) throw new Error(meta.error.message);
        if (!String(meta.mimeType || "").startsWith("image/")) throw new Error("No es una imagen");

        let img = null;
        if (meta.thumbnailLink) {
          const r = await fetch(meta.thumbnailLink.replace(/=s\d+$/, "=s1600"));
          if (r.ok) img = r;
        }
        if (!img) {
          const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, auth);
          if (!r.ok) throw new Error(`Drive ${r.status}`);
          img = r;
        }
        return new Response(img.body, {
          headers: {
            ...corsHeaders,
            "Content-Type": img.headers.get("Content-Type") || meta.mimeType,
            "Cache-Control": "public, max-age=86400",
          },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Ruta: generar imagen con IA (Gemini) para fondos de carrusel ──
    // Requiere el secreto GEMINI_API_KEY. Modelo opcional en la variable GEMINI_IMAGE_MODEL.
    // Modo directo: el navegador arma el cuerpo de Gemini y el Worker solo lo reenvía (sin leer ni convertir nada).
    // Así el Worker no se queda sin CPU con imágenes grandes (antes a veces salía "Failed to fetch").
    if (path === "/image/generate" && url.searchParams.get("modo") === "directo") {
      if (!env.GEMINI_API_KEY) {
        return new Response(JSON.stringify({ error: "Falta el secreto GEMINI_API_KEY en el Worker" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const model = env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: request.body,
      });
      return new Response(res.body, { status: res.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (path === "/image/generate") {
      try {
        if (request.method !== "POST") throw new Error("Usa POST");
        if (!env.GEMINI_API_KEY) throw new Error("Falta el secreto GEMINI_API_KEY en el Worker");
        const { prompt, aspectRatio = "4:5", referencia, referenciaMime = "image/jpeg", referencias = [] } = await request.json();
        if (!prompt || String(prompt).length > 4000) throw new Error("Prompt vacío o demasiado largo");
        // referencias (opcional): imágenes base64 (fotos reales del sujeto y/o referencia de estilo), en orden
        const imgs = [...(referencia ? [{ data: referencia, mime: referenciaMime }] : []), ...referencias].slice(0, 3);
        const partes = [
          ...imgs.map((r) => ({ inlineData: { mimeType: r.mime || "image/jpeg", data: r.data } })),
          { text: String(prompt) },
        ];

        const model = env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
            body: JSON.stringify({
              contents: [{ parts: partes }],
              generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio } },
            }),
          }
        );
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);

        const parte = (data.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
        const inline = parte?.inlineData || parte?.inline_data;
        if (!inline?.data) throw new Error("El modelo no devolvió imagen");

        const bytes = Uint8Array.from(atob(inline.data), (c) => c.charCodeAt(0));
        return new Response(bytes, {
          headers: { ...corsHeaders, "Content-Type": inline.mimeType || inline.mime_type || "image/png" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Ruta: animar una imagen como clip de video (Gemini Omni Flash) ──
    // Requiere GEMINI_API_KEY. Modelo opcional: GEMINI_VIDEO_MODEL. Resolución: GEMINI_VIDEO_RES (por defecto 720p).
    if (path === "/visual/video") {
      try {
        if (request.method !== "POST") throw new Error("Usa POST");
        if (!env.GEMINI_API_KEY) throw new Error("Falta el secreto GEMINI_API_KEY en el Worker");
        const { imagen, mime = "image/jpeg", prompt } = await request.json();
        if (!prompt || String(prompt).length > 3000) throw new Error("Prompt vacío o demasiado largo");
        const input = imagen
          ? [{ type: "image", data: imagen, mime_type: mime }, { type: "text", text: String(prompt) }]
          : String(prompt);
        const base = "https://generativelanguage.googleapis.com/v1beta";
        const auth = { "x-goog-api-key": env.GEMINI_API_KEY };
        const res = await fetch(`${base}/interactions`, {
          method: "POST",
          headers: { ...auth, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: env.GEMINI_VIDEO_MODEL || "gemini-omni-1.1-flash",
            input,
            response_format: { type: "video", aspect_ratio: "9:16", resolution: env.GEMINI_VIDEO_RES || "720p", delivery: "uri" },
            ...(imagen ? { generation_config: { video_config: { task: "image_to_video" } } } : {}),
          }),
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));

        // Buscar el bloque de video dentro de la respuesta
        const buscar = (o) => {
          if (!o || typeof o !== "object") return null;
          if (o.type === "video" && (o.data || o.uri)) return o;
          for (const v of Object.values(o)) { const r = buscar(v); if (r) return r; }
          return null;
        };
        const video = buscar(data);
        if (!video) throw new Error("El modelo no devolvió video: " + JSON.stringify(data).slice(0, 300));

        if (video.data) {
          const bytes = Uint8Array.from(atob(video.data), (c) => c.charCodeAt(0));
          return new Response(bytes, { headers: { ...corsHeaders, "Content-Type": "video/mp4" } });
        }

        // Entregado como archivo: esperar a que esté listo y descargarlo
        let uri = video.uri;
        const m = uri.match(/files\/([^/:?]+)/);
        if (m) {
          for (let i = 0; i < 60; i++) {
            const st = await (await fetch(`${base}/files/${m[1]}`, { headers: auth })).json();
            if (st.state === "ACTIVE" || !st.state) break;
            if (st.state === "FAILED") throw new Error("La generación del video falló");
            await new Promise((r) => setTimeout(r, 4000));
          }
          uri = `${base}/files/${m[1]}:download?alt=media`;
        }
        const archivo = await fetch(uri, { headers: auth });
        if (!archivo.ok) throw new Error(`No se pudo descargar el video (${archivo.status})`);
        return new Response(archivo.body, { headers: { ...corsHeaders, "Content-Type": "video/mp4" } });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Rutas: narrador con ElevenLabs ───────────────────
    // Requiere el secreto ELEVENLABS_API_KEY. Voz por defecto opcional: variable ELEVENLABS_VOICE_ID.
    if (path === "/tts/voices") {
      try {
        if (!env.ELEVENLABS_API_KEY) throw new Error("Falta el secreto ELEVENLABS_API_KEY en el Worker");
        const res = await fetch("https://api.elevenlabs.io/v1/voices", {
          headers: { "xi-api-key": env.ELEVENLABS_API_KEY },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.detail?.message || data?.detail || `ElevenLabs ${res.status}`);
        const voces = (data.voices || []).map((v) => ({
          id: v.voice_id, nombre: v.name, categoria: v.category, etiquetas: v.labels || {}, muestra: v.preview_url,
        }));
        return new Response(JSON.stringify({ voces, porDefecto: env.ELEVENLABS_VOICE_ID || null }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    if (path === "/tts") {
      try {
        if (request.method !== "POST") throw new Error("Usa POST");
        if (!env.ELEVENLABS_API_KEY) throw new Error("Falta el secreto ELEVENLABS_API_KEY en el Worker");
        const { text, voiceId, previousText, nextText } = await request.json();
        const voz = voiceId || env.ELEVENLABS_VOICE_ID;
        if (!voz) throw new Error("Elige una voz");
        if (!text || String(text).length > 1200) throw new Error("Texto vacío o demasiado largo");
        const res = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voz)}/with-timestamps?output_format=mp3_44100_128`,
          {
            method: "POST",
            headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "Content-Type": "application/json" },
            body: JSON.stringify({
              text: String(text),
              model_id: env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2",
              previous_text: previousText || undefined,
              next_text: nextText || undefined,
              voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true },
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.detail?.message || JSON.stringify(data?.detail || data).slice(0, 300));
        return new Response(JSON.stringify({ audio: data.audio_base64, alineacion: data.alignment || data.normalized_alignment }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Ruta: Anthropic (default) ────────────────────────
    if (request.method !== "POST") {
      return new Response("Method not allowed", {
        status: 405,
        headers: corsHeaders
      });
    }

    const body = await request.text();
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body,
    });

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set("Access-Control-Allow-Origin", "*");

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  },
};

// ── Helper: JWT para Google OAuth2 ──────────────────────
async function getGoogleToken(env, scopeType = "sheets") {
  const scopes = {
    sheets: "https://www.googleapis.com/auth/spreadsheets",
    drive: "https://www.googleapis.com/auth/drive.readonly",
  };

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: env.GOOGLE_CLIENT_EMAIL,
    scope: scopes[scopeType],
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };

  const encode = obj =>
    btoa(JSON.stringify(obj))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

  const headerB64 = encode(header);
  const payloadB64 = encode(payload);
  const signingInput = `${headerB64}.${payloadB64}`;

  // Importar la private key PEM
  const pemKey = env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n");
  const pemBody = pemKey
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s/g, "");
  const keyBytes = Uint8Array.from(atob(pemBody), c => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes.buffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const encoder = new TextEncoder();
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    encoder.encode(signingInput)
  );

  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");

  const jwt = `${signingInput}.${sigB64}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });

  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) {
    throw new Error(`Google auth failed: ${JSON.stringify(tokenData)}`);
  }
  return tokenData.access_token;
}


/* ═══ Instagram: publicación del plan de contenido ════════════════════════
   Funciona de dos formas (el Worker detecta cuál según el secreto que exista):
   A) FB_TOKEN  → API de Instagram con inicio de sesión de Facebook (Instagram vinculado a una página de Facebook).
                  Se recomienda el token de la PÁGINA sacado de un token de usuario largo: no vence.
   B) IG_TOKEN  → API de Instagram con inicio de sesión de Instagram (token de 60 días; se renueva solo con EP_KV).
   Además:  SUPABASE_URL y SUPABASE_KEY (clave anon de Supabase). */

/** Cuenta conectada: { host, token, igId, usuario, modo } */
async function cuentaIG(env) {
  if (env.FB_TOKEN) {
    const host = "https://graph.facebook.com";
    const pedir = async (ruta, token) => {
      const r = await fetch(`${host}/${ruta}${ruta.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`);
      const d = await r.json();
      if (d.error) throw new Error(`Facebook: ${d.error.message}`);
      return d;
    };
    // Token de página: /me es la página
    const yo = await pedir("me?fields=id,name,instagram_business_account{id,username}", env.FB_TOKEN).catch(() => null);
    if (yo?.instagram_business_account?.id) {
      return { host, token: env.FB_TOKEN, igId: yo.instagram_business_account.id, usuario: yo.instagram_business_account.username, pagina: yo.name, modo: "facebook" };
    }
    // Token de usuario: buscar la página que tiene el Instagram vinculado
    const paginas = await pedir("me/accounts?fields=name,access_token,instagram_business_account{id,username}&limit=50", env.FB_TOKEN);
    const p = (paginas.data || []).find((x) => x.instagram_business_account?.id);
    if (!p) throw new Error("Ninguna página de Facebook de esta cuenta tiene un Instagram profesional vinculado");
    return { host, token: p.access_token, igId: p.instagram_business_account.id, usuario: p.instagram_business_account.username, pagina: p.name, modo: "facebook" };
  }
  let token = env.IG_TOKEN;
  if (env.EP_KV) token = (await env.EP_KV.get("ig_token")) || token;
  if (!token) throw new Error("Falta el secreto FB_TOKEN (o IG_TOKEN) en el Worker");
  const host = "https://graph.instagram.com";
  const r = await fetch(`${host}/me?fields=user_id,username&access_token=${encodeURIComponent(token)}`);
  const d = await r.json();
  if (d.error) throw new Error(`Instagram: ${d.error.message}`);
  return { host, token, igId: d.user_id, usuario: d.username, modo: "instagram" };
}

async function ig(cta, ruta, { metodo = "GET", params = {} } = {}) {
  const u = new URL(`${cta.host}/${ruta}`);
  const cuerpo = new URLSearchParams({ ...params, access_token: cta.token });
  let res;
  if (metodo === "GET") {
    cuerpo.forEach((v, k) => u.searchParams.set(k, v));
    res = await fetch(u.toString());
  } else {
    res = await fetch(u.toString(), { method: "POST", body: cuerpo });
  }
  const data = await res.json();
  if (data.error) throw new Error(`Instagram: ${data.error.message}`);
  return data;
}

async function igEstado(env) {
  const cta = await cuentaIG(env);
  let cupo = null;
  try { cupo = await ig(cta, `${cta.igId}/content_publishing_limit`, { params: { fields: "quota_usage,config" } }); } catch { /* opcional */ }
  // Seguidores para los indicadores de la Oficina
  let perfil = null;
  try { perfil = await ig(cta, cta.igId, { params: { fields: "followers_count,media_count" } }); } catch { /* opcional */ }
  return {
    conectado: true, usuario: cta.usuario, pagina: cta.pagina || null, modo: cta.modo, cupo: cupo?.data?.[0] || null,
    seguidores: perfil?.followers_count ?? null, publicaciones: perfil?.media_count ?? null,
    // Con token de Facebook (página) no hay que renovar nada
    renovacionAutomatica: cta.modo === "facebook" || !!env.EP_KV,
  };
}

/* KPIs de redes (Iván): Earth Park + competencia/referentes con business_discovery de Instagram.
   Solo funciona con cuentas profesionales (empresa o creador); las personales devuelven error. */
const CAMPOS_PERFIL = "username,name,biography,followers_count,follows_count,media_count,profile_picture_url";
const CAMPOS_MEDIA = "caption,like_count,comments_count,media_type,media_product_type,permalink,timestamp";

function resumirCuenta(perfil, media) {
  const posts = (media || []).filter((m) => m.timestamp);
  const seg = perfil.followers_count || 0;
  const interacciones = posts.map((m) => (m.like_count || 0) + (m.comments_count || 0));
  const prom = interacciones.length ? interacciones.reduce((a, b) => a + b, 0) / interacciones.length : 0;
  const fechas = posts.map((m) => new Date(m.timestamp).getTime()).sort((a, b) => b - a);
  const semanas = fechas.length > 1 ? Math.max(1, (fechas[0] - fechas.at(-1)) / (7 * 86400000)) : 1;
  const reels = posts.filter((m) => m.media_product_type === "REELS").length;
  const top = [...posts].sort((a, b) => ((b.like_count || 0) + (b.comments_count || 0)) - ((a.like_count || 0) + (a.comments_count || 0))).slice(0, 3);
  return {
    usuario: perfil.username, nombre: perfil.name || "", bio: (perfil.biography || "").slice(0, 300), foto: perfil.profile_picture_url || null,
    seguidores: seg, publicaciones: perfil.media_count || 0,
    analizadas: posts.length,
    promedio_interacciones: Math.round(prom),
    engagement: seg ? +(prom / seg * 100).toFixed(2) : 0,          // % de seguidores que interactúa por publicación
    por_semana: posts.length > 1 ? +(posts.length / semanas).toFixed(1) : posts.length,
    reels_pct: posts.length ? Math.round((reels / posts.length) * 100) : 0,
    ultima: fechas[0] ? new Date(fechas[0]).toISOString() : null,
    top: top.map((m) => ({ tipo: m.media_product_type === "REELS" ? "reel" : m.media_type === "CAROUSEL_ALBUM" ? "carrusel" : "foto",
      interacciones: (m.like_count || 0) + (m.comments_count || 0), texto: (m.caption || "").slice(0, 160), url: m.permalink, fecha: m.timestamp })),
  };
}

async function kpisRedes(env, usuarios) {
  const cta = await cuentaIG(env);
  if (cta.modo !== "facebook") throw new Error("Para ver la competencia, el Worker debe usar FB_TOKEN (inicio de sesión con Facebook)");
  const propio = await ig(cta, cta.igId, { params: { fields: `${CAMPOS_PERFIL},media.limit(12){${CAMPOS_MEDIA}}` } });
  const cuentas = [{ ...resumirCuenta(propio, propio.media?.data), propia: true }];
  const lista = [...new Set(usuarios.map((u) => String(u).replace(/^@/, "").trim().toLowerCase()).filter(Boolean))].slice(0, 15);
  for (const u of lista) {
    try {
      const d = await ig(cta, cta.igId, { params: { fields: `business_discovery.username(${u}){${CAMPOS_PERFIL},media.limit(12){${CAMPOS_MEDIA}}}` } });
      const b = d.business_discovery;
      cuentas.push(resumirCuenta(b, b.media?.data));
    } catch (e) {
      cuentas.push({ usuario: u, error: /not.*business|cannot be found|Invalid user/i.test(e.message)
        ? "Cuenta personal o privada: Instagram no comparte sus números" : e.message.slice(0, 160) });
    }
  }
  return { fecha: new Date().toISOString(), cuentas };
}

/* ── TikTok ─────────────────────────────────────────────────
   Secretos: TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET. Almacenamiento: EP_KV (KV de Cloudflare).
   Para carruseles (fotos), TikTok exige un prefijo de URL verificado: TIKTOK_VERIF_ARCHIVO + TIKTOK_VERIF_CONTENIDO (y, para Sandbox, TIKTOK_VERIF_ARCHIVO2 + TIKTOK_VERIF_CONTENIDO2). */
const TT = "https://open.tiktokapis.com/v2";

function tiktokKV(env) {
  if (!env.EP_KV) throw new Error("Falta el almacenamiento EP_KV en el Worker (ver docs/tiktok.md)");
  if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) throw new Error("Faltan TIKTOK_CLIENT_KEY y TIKTOK_CLIENT_SECRET en el Worker");
  return env.EP_KV;
}

async function tiktokUrlAutorizar(env, origen) {
  const kv = tiktokKV(env);
  const estado = crypto.randomUUID();
  await kv.put(`tiktok_state_${estado}`, "1", { expirationTtl: 600 });
  const q = new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY, scope: "user.info.basic,video.upload", response_type: "code", redirect_uri: `${origen}/tiktok/callback`, state: estado });
  return `https://www.tiktok.com/v2/auth/authorize/?${q}`;
}

async function tiktokToken(env, params) {
  const r = await fetch(`${TT}/oauth/token/`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY, client_secret: env.TIKTOK_CLIENT_SECRET, ...params }),
  });
  const d = await r.json();
  if (!d.access_token) throw new Error(`TikTok: ${d.error_description || d.error || "no dio permiso"}`);
  return { access: d.access_token, vence: Date.now() + (d.expires_in || 86400) * 1000, refresh: d.refresh_token, open_id: d.open_id };
}

async function tiktokGuardarPermiso(env, origen, code, estado) {
  const kv = tiktokKV(env);
  if (!estado || !(await kv.get(`tiktok_state_${estado}`))) throw new Error("El enlace de conexión venció. Vuelve a tocar 'Conectar TikTok'.");
  await kv.delete(`tiktok_state_${estado}`);
  const t = await tiktokToken(env, { code, grant_type: "authorization_code", redirect_uri: `${origen}/tiktok/callback` });
  await kv.put("tiktok", JSON.stringify(t));
}

/** Token vigente (se renueva solo; el permiso de renovación dura un año). */
async function tiktokAcceso(env) {
  const kv = tiktokKV(env);
  const t = JSON.parse((await kv.get("tiktok")) || "null");
  if (!t) throw new Error("TikTok no está conectado");
  if (t.vence > Date.now() + 120000) return t.access;
  const n = await tiktokToken(env, { grant_type: "refresh_token", refresh_token: t.refresh });
  await kv.put("tiktok", JSON.stringify({ ...t, ...n, refresh: n.refresh || t.refresh }));
  return n.access;
}

async function tiktokApi(env, ruta, cuerpo) {
  const r = await fetch(`${TT}${ruta}`, {
    method: cuerpo ? "POST" : "GET",
    headers: { Authorization: `Bearer ${await tiktokAcceso(env)}`, "Content-Type": "application/json; charset=UTF-8" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (d.error?.code && d.error.code !== "ok") throw new Error(`TikTok: ${d.error.message || d.error.code}`);
  return d.data || {};
}

async function tiktokEstado(env) {
  if (!env.EP_KV || !env.TIKTOK_CLIENT_KEY) return { conectado: false, configurado: false };
  if (!(await env.EP_KV.get("tiktok"))) return { conectado: false, configurado: true };
  try {
    const d = await tiktokApi(env, "/user/info/?fields=open_id,display_name,avatar_url");
    return { conectado: true, configurado: true, nombre: d.user?.display_name || "", foto: d.user?.avatar_url || null };
  } catch (e) {
    return { conectado: false, configurado: true, error: e.message };
  }
}

/** Manda la publicación a la bandeja de TikTok (video o fotos). Oscar recibe la notificación y publica. */
async function tiktokBorrador(env, fila, origenWorker) {
  const urls = fila.media_urls || [];
  if (!urls.length) throw new Error("Esa publicación todavía no tiene archivos (envíala primero a Lu)");
  let publishId;
  if (fila.tipo === "reel") {
    const v = await fetch(urls[0]);
    if (!v.ok) throw new Error("No pude bajar el video de Supabase");
    const bytes = await v.arrayBuffer();
    const n = bytes.byteLength;
    const d = await tiktokApi(env, "/post/publish/inbox/video/init/", {
      source_info: { source: "FILE_UPLOAD", video_size: n, chunk_size: n, total_chunk_count: 1 },
    });
    const up = await fetch(d.upload_url, {
      method: "PUT", headers: { "Content-Type": "video/mp4", "Content-Range": `bytes 0-${n - 1}/${n}` }, body: bytes,
    });
    if (!up.ok) throw new Error(`TikTok no recibió el video (${up.status})`);
    publishId = d.publish_id;
  } else {
    // Fotos: TikTok las descarga desde el prefijo verificado del Worker
    const base = "/storage/v1/object/public/videos/";
    const fotos = urls.slice(0, 35).map((u) => `${origenWorker}/tiktok/foto/${u.split(base)[1] || ""}`);
    const texto = String(fila.caption || fila.tema || "").trim();
    const d = await tiktokApi(env, "/post/publish/content/init/", {
      post_info: { title: (fila.tema || "Earth Park").slice(0, 90), description: texto.slice(0, 4000) },
      source_info: { source: "PULL_FROM_URL", photo_cover_index: 0, photo_images: fotos },
      post_mode: "MEDIA_UPLOAD", media_type: "PHOTO",
    });
    publishId = d.publish_id;
  }
  await sbActualizar(env, fila.id, { tiktok_estado: "bandeja", tiktok_publish_id: publishId || null, tiktok_error: null });
  return { ok: true, publish_id: publishId };
}

/** Fotos del carrusel para TikTok (solo archivos del bucket "videos" de Supabase) + archivo de verificación. */
async function tiktokFoto(env, ruta) {
  // Archivos de verificación de TikTok (uno por ambiente: Producción y Sandbox), con o sin ".txt" al final
  const sinTxt = (x) => String(x || "").replace(/\.txt$/i, "");
  for (const n of ["", "2"]) {
    const archivo = env[`TIKTOK_VERIF_ARCHIVO${n}`];
    if (archivo && sinTxt(ruta) === sinTxt(archivo)) {
      return new Response(env[`TIKTOK_VERIF_CONTENIDO${n}`] || "", { headers: { "Content-Type": "text/plain" } });
    }
  }
  if (!/^instagram\/[\w.-]+\.(jpg|jpeg|webp)$/i.test(ruta)) return new Response("No encontrado", { status: 404 });
  const r = await fetch(`${env.SUPABASE_URL}/storage/v1/object/public/videos/${ruta}`);
  if (!r.ok) return new Response("No encontrado", { status: 404 });
  return new Response(r.body, { headers: { "Content-Type": r.headers.get("Content-Type") || "image/jpeg", "Cache-Control": "public, max-age=86400" } });
}

/* Supabase (REST) */
function sb(env, ruta, opciones = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) throw new Error("Faltan SUPABASE_URL y SUPABASE_KEY en el Worker");
  return fetch(`${env.SUPABASE_URL}/rest/v1/${ruta}`, {
    ...opciones,
    headers: { apikey: env.SUPABASE_KEY, Authorization: `Bearer ${env.SUPABASE_KEY}`, "Content-Type": "application/json", ...(opciones.headers || {}) },
  });
}
async function sbActualizar(env, id, cambios) {
  const r = await sb(env, `contenido_plan?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH", body: JSON.stringify({ ...cambios, actualizado_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`Supabase: ${await r.text()}`);
}

/** Crea el contenedor de Instagram para una publicación del plan. */
async function crearContenedor(cta, igId, fila) {
  const urls = fila.media_urls || [];
  if (!urls.length) throw new Error("La publicación no tiene archivos (envíala desde el carrusel o el video)");
  const caption = (fila.caption || "").slice(0, 2200);
  if (fila.tipo === "reel") {
    // Sin portada, Instagram usa el primer cuadro (puede ser negro). media_urls = [video, portada]; si no hay portada, el cuadro del segundo 2.
    const portada = urls[1] ? { cover_url: urls[1] } : { thumb_offset: "2000" };
    const c = await ig(cta, `${igId}/media`, { metodo: "POST", params: { media_type: "REELS", video_url: urls[0], caption, share_to_feed: "true", ...portada } });
    return c.id;
  }
  if (urls.length === 1) {
    const c = await ig(cta, `${igId}/media`, { metodo: "POST", params: { image_url: urls[0], caption } });
    return c.id;
  }
  const hijos = [];
  for (const u of urls.slice(0, 20)) {
    const c = await ig(cta, `${igId}/media`, { metodo: "POST", params: { image_url: u, is_carousel_item: "true" } });
    hijos.push(c.id);
  }
  const c = await ig(cta, `${igId}/media`, { metodo: "POST", params: { media_type: "CAROUSEL", children: hijos.join(","), caption } });
  return c.id;
}

/**
 * Revisa la cola: publicaciones "programadas" cuya hora ya llegó.
 * Paso 1: crea el contenedor (Instagram descarga el archivo). Paso 2: cuando está FINISHED, publica.
 * Los videos tardan en procesarse: si aún no están listos, se reintenta en la siguiente vuelta.
 */
async function procesarPublicaciones(env, soloId = null) {
  const ahora = new Date().toISOString();
  const filtro = soloId
    ? `id=eq.${encodeURIComponent(soloId)}`
    : `estado=eq.programada&fecha_publicacion=lte.${encodeURIComponent(ahora)}&order=fecha_publicacion.asc&limit=5`;
  const r = await sb(env, `contenido_plan?select=*&${filtro}`);
  if (!r.ok) throw new Error(`Supabase: ${await r.text()}`);
  const filas = await r.json();
  if (!filas.length) return { procesadas: 0, resultados: [] };

  const cta = await cuentaIG(env);
  const resultados = [];
  for (const fila of filas) {
    if (fila.estado !== "programada") continue;
    try {
      let contenedor = fila.ig_contenedor;
      if (!contenedor) {
        contenedor = await crearContenedor(cta, cta.igId, fila);
        await sbActualizar(env, fila.id, { ig_contenedor: contenedor, error: null });
      }
      // Esperar un poco por el procesamiento (las fotos suelen estar listas de inmediato)
      let estado = "IN_PROGRESS";
      for (let k = 0; k < 6; k++) {
        estado = (await ig(cta, contenedor, { params: { fields: "status_code" } })).status_code;
        if (estado !== "IN_PROGRESS") break;
        await new Promise((res) => setTimeout(res, 5000));
      }
      if (estado === "FINISHED") {
        const pub = await ig(cta, `${cta.igId}/media_publish`, { metodo: "POST", params: { creation_id: contenedor } });
        let permalink = null;
        try { permalink = (await ig(cta, pub.id, { params: { fields: "permalink" } })).permalink; } catch { /* opcional */ }
        await sbActualizar(env, fila.id, { estado: "publicada", ig_media_id: pub.id, ig_permalink: permalink, error: null });
        resultados.push({ id: fila.id, estado: "publicada", permalink });
        // También a TikTok (como borrador) si está conectado y no se mandó antes
        if (!fila.tiktok_estado && env.EP_KV && (await env.EP_KV.get("tiktok"))) {
          try { await tiktokBorrador(env, fila, env.WORKER_URL || "https://earth-park-proxy.davidroa1102.workers.dev"); }
          catch (e) { await sbActualizar(env, fila.id, { tiktok_estado: "error", tiktok_error: e.message.slice(0, 300) }).catch(() => {}); }
        }
      } else if (estado === "ERROR" || estado === "EXPIRED") {
        await sbActualizar(env, fila.id, { estado: "lista", ig_contenedor: null, error: `Instagram no pudo procesar el archivo (${estado}). Revisa el formato y vuelve a programar.` });
        resultados.push({ id: fila.id, estado: "error" });
      } else {
        resultados.push({ id: fila.id, estado: "procesando" }); // se revisa en la próxima vuelta del temporizador
      }
    } catch (e) {
      await sbActualizar(env, fila.id, { error: e.message }).catch(() => {});
      resultados.push({ id: fila.id, estado: "error", error: e.message });
    }
  }
  return { procesadas: resultados.length, resultados };
}

/** Renueva el token largo (dura 60 días) una vez por semana, si hay KV para guardarlo. */
async function renovarTokenSiToca(env) {
  if (!env.EP_KV || env.FB_TOKEN) return;
  const ultima = Number(await env.EP_KV.get("ig_token_renovado") || 0);
  if (Date.now() - ultima < 7 * 86400000) return;
  const token = (await env.EP_KV.get("ig_token")) || env.IG_TOKEN;
  if (!token) return;
  const res = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`);
  const data = await res.json();
  if (data.access_token) {
    await env.EP_KV.put("ig_token", data.access_token);
    await env.EP_KV.put("ig_token_renovado", String(Date.now()));
  }
}

# Postvisita

Pantalla **Operación → Postvisita** (`/postvisita`). Dice qué hacer con cada grupo después de su visita y arma los mensajes. **La app nunca envía nada sola**: copias el texto o abres WhatsApp con el mensaje listo, y tú lo envías.

Código: `src/modulos/postvisita/` (los cálculos están en `calculo.js`, con pruebas en `tests/postvisita.test.js`).

## Cronograma

Los días se cuentan desde la fecha de salida, en hora de Colombia.

| Cuándo | Qué |
|---|---|
| Día +1 | Generar la encuesta y enviar el agradecimiento |
| Día +1 a +2 (antes de 48 h) | Llamar a quien calificó 6 o menos |
| Día +1 a +3 | Informe interno |
| Día +3 | Recordatorio de la encuesta (solo si faltan respuestas) |
| Día +30 a +60 | Oferta de regreso |

La lista muestra los grupos que salieron en los últimos 60 días: primero los que tienen algo para hoy y luego los más recientes. Una tarea pasa a "hecha" cuando la marcas: **Ya lo envié**, **Ya lo llamamos** o el informe marcado como hecho.

## Encuesta

1. Abre la reserva en Postvisita → **Encuesta**. Ves las preguntas antes de crearla: las generales, las de hospedaje si el grupo durmió en el parque y una fila por cada experiencia y aliado de la cotización.
2. Toca **Crear encuesta**. El Worker (`POST /encuestas/crear`) le pide al Apps Script que cree el formulario de Google, lo publique y lo conecte a la hoja de respuestas, en una pestaña con el nombre del grupo (por ejemplo "2D1N – Familia Pérez 15 ene"). Si ya existía, devuelve la misma.
3. Si falla, puedes crear el formulario a mano en Google Forms y pegar el enlace y el nombre de la pestaña.

Las respuestas se leen igual que en la pantalla **Encuestas**. Las personas del grupo se guardan en `parametros → encuestas_grupos` para calcular la tasa de respuesta.

La conexión con Google se configura una sola vez: ver `docs/servidor.md`, sección "Crear encuestas de postvisita".

## Mensajes

- **Agradecimiento**, **Recordatorio** y **Oferta de regreso**, con el texto exacto de las plantillas. Lo que se sabe (grupo, fecha, plan, personas, enlace de la encuesta, redes) se llena solo; lo demás lo escribes en la pantalla.
- Si queda algo entre corchetes sin llenar, la app avisa antes de copiar.
- En el agradecimiento, el organizador, el líder y el símbolo son opcionales: si no los llenas, se quita esa frase o esa línea.
- Los enlaces de la reseña de Google, Instagram, TikTok y Facebook se guardan una vez en **Precios → Empresa → Postvisita**.
- El teléfono sale de la reserva, de la cotización o de las notas ("Tel."). Si no hay, puedes escribirlo y se guarda en la reserva.

## Resultados y alertas

- Respuestas recibidas frente a personas del grupo, satisfacción promedio (1 a 10), cuánto recomendarían Earth Park (0 a 10) y comentarios.
- Quien calificó la satisfacción o la recomendación con 6 o menos aparece en **Llamar**, con su celular si lo dejó. Al tocar **Ya lo llamamos** se guarda una clave anónima, no el nombre ni el teléfono.

## Informe interno

Qué salió bien, qué falló, qué mejorar, el responsable y la fecha, la satisfacción, y el costo real frente al cotizado. Es solo para el equipo.

## Dónde se guarda

Todo va dentro de la reserva, en `datos.postvisita` (tabla `reservas_dash`). No hay tablas nuevas:

```json
{
  "encuesta": { "url": "…", "url_editar": "…", "pestaña": "…", "creada": "2027-01-16", "manual": false },
  "enviados": { "agradecimiento": "2027-01-16" },
  "llamados": { "p1x2y3": "2027-01-17" },
  "campos": { "drive": "…", "organizador": "…" },
  "informe": { "bien": "…", "fallo": "…", "mejora": "…", "responsable": "…", "fecha": "…", "hecho": true }
}
```

Actualizar la reserva desde la cotización conserva la postvisita.

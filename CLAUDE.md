# Noti-KAS — Guía para Claude

Noti-KAS es un **noticiero diario automático con ventana de revisión**: cada
madrugada arma un borrador (noticias multi-fuente + tips + clima + frase + dato
+ reflexión), deja una ventana para revisarlo/editarlo, y luego publica audio +
feed RSS. Funciones serverless en `api/`, Vercel, datos en Supabase.

## Preferencias de trabajo

1. **Subir directo a `main`** salvo que se pida lo contrario. Sin PRs sin pedirlo.
2. **Cerrar con botones** (AskUserQuestion) proponiendo el siguiente paso.
3. **Idioma: español (México).**

## Flujo (dos fases)

- `api/cron-build.js` (≈3:00 a.m.): resuelve rubros del día → recolecta →
  Claude → BORRADOR (`status='review'`, ventana hasta 4:15).
- `api/cron-publish.js` (≈4:15 a.m.): si no está `held`, genera audio y publica
  (`status='published'`, crea `notikas_episodes`).
- `api/admin.js` + `admin.html`: panel (PIN) con Hoy/Rubros/Calendario/Histórico.
- `api/rss.js`, `api/latest.js`, `api/stream.js`: feed, página pública, audio.
- Toda la lógica compartida está en `api/_lib.js` (catálogo de categorías,
  horario, recolección, clima, Claude, guion, TTS, `buildDay`, `publishDay`).

## Modelo de datos

- `notikas_messages`: borrador del día (`content` JSON, `categories`, `status`
  review|published|held, `edited`, `review_until`).
- `notikas_episodes`: episodio publicado (solo al publicar).
- `notikas_day_plan`: override de rubros por fecha.
- `notikas_settings`: clave/valor (`weekly_schedule`, etc.).
- `notikas_logs`: bitácora.

## Notas técnicas

- Recolección multi-fuente vía RSS de Google Noticias MX (sin API key);
  `clusterize()` estima cuántos medios repiten cada historia.
- **Política permitida** (rubro `politica`). Quitar reglas de exclusión.
- Catálogo en `CATALOG` (core + trending). Default: `DEFAULT_CATEGORIES`.
- Clima vía Open-Meteo. TTS ElevenLabs con respaldo OpenAI.
- Fechas en hora de México con `mxFor` (¡no convertir dos veces la zona!).
- Secretos solo del lado servidor.

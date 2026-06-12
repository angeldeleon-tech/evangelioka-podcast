# Noti-KAS 🗞️

Noticiero diario **en automático**, con **ventana de revisión**. Cada madrugada
investiga noticias de **varias fuentes** (Google Noticias México, cientos de
medios), detecta las historias **más repetidas/cubiertas**, arma un guion (con
tips, clima, frase y dato curioso), te deja una ventana para revisarlo/editarlo
y luego publica el episodio con audio (TTS) y feed RSS.

Inspirado en *Evangelio del Líder* (evangelioKA): mismo patrón
`contenido → audio → Supabase → RSS/página pública`, orientado a noticias.

## Flujo de dos fases (seguridad y calidad)

```
Fase 1 — ARMAR  (Vercel Cron 09:00 UTC ≈ 3:00 a.m. Monterrey)
  GET /api/cron-build
   1. Resuelve los RUBROS del día (plantilla semanal u override por fecha)
   2. Recolecta noticias multi-fuente + clima
   3. Claude arma el guion → guarda como BORRADOR (status 'review')
   → Queda una ventana para revisar/editar en /admin

Fase 2 — PUBLICAR  (Vercel Cron 10:15 UTC ≈ 4:15 a.m. Monterrey)
  GET /api/cron-publish
   1. Toma el borrador de hoy (con tus ediciones si las hubo)
   2. Si está EN PAUSA (hold) → no publica
   3. Genera audio (ElevenLabs / respaldo OpenAI) → episodio → status 'published'
```

Durante la ventana (≈ 3:00 → 4:15 a.m.) puedes, en `/admin`:
- **Ver y editar** el guion del día.
- **Pausar** la publicación (no sale hoy) o **reanudar**.
- **Publicar ahora** (no esperar a las 4:15).
- **Regenerar** el borrador.

Si no haces nada, a las 4:15 se publica solo. ✅

## Qué incluye cada episodio

- **N noticias** (una por rubro elegido ese día). Si un rubro no tiene noticia
  sólida, se sustituye por un **Tip** útil.
- **Tip rápido de tecnología** y **tip rápido de salud**.
- **El clima** del día (Open-Meteo, sin API key).
- **Frase motivacional** y **dato curioso**.
- **Reflexión de cierre** que **engloba** 2-3 (o todas) las noticias/tips.

## Panel `/admin` (protegido con PIN)

- **📋 Hoy**: revisa/edita el borrador, contador a la publicación, pausar/publicar.
- **⚙️ Rubros**: elige con *checkboxes* las categorías de cada día de la semana.
  Incluye **categorías principales** y **sugerencias de tendencia** (IA, finanzas,
  cripto, videojuegos, autos, viral, startups, espacio, gastronomía…).
- **📅 Calendario**: muestra los rubros que se buscarán cada día; permite
  *override* por fecha y regenerar un día.
- **🗂️ Histórico**: qué se construyó cada día y con qué rubros.

## Puesta en marcha

1. **Supabase**: ejecuta `db/schema.sql` y crea un bucket público `notikas`.
2. **Vercel**: importa el repo y define las variables de entorno (abajo).
3. **Cron**: ya están en `vercel.json` (2 jobs: armar y publicar). Define
   `CRON_SECRET` en Vercel para asegurarlos. En plan Hobby caben 2 crons diarios.
4. **RSS**: registra `https://TU-DOMINIO/api/rss` en Apple/Spotify una sola vez.

### Variables de entorno

| Variable | Req. | Descripción |
|---|---|---|
| `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` | ✅ | Proyecto Supabase |
| `ANTHROPIC_API_KEY` | ✅ | Claude (arma el contenido) |
| `ADMIN_PIN` | ✅ | Acceso al panel `/admin` y disparos manuales |
| `CRON_SECRET` | ✅ | Protege los crons (`Authorization: Bearer …`) |
| `ELEVENLABS_API_KEY` + `ELEVENLABS_VOICE_ID` | ➖ | Voz principal (recomendado) |
| `OPENAI_API_KEY` | ➖ | Respaldo de TTS (`onyx`) |
| `NOTIKAS_BASE_URL` | ➖ | URL pública (para el feed) |
| `NOTIKAS_TITLE` / `NOTIKAS_AUTHOR` / `NOTIKAS_EMAIL` / `NOTIKAS_COVER_IMAGE` | ➖ | Branding del feed |
| `NOTIKAS_BUCKET` | ➖ | Bucket de Storage (default `notikas`) |
| `NOTIKAS_CITY` / `NOTIKAS_LAT` / `NOTIKAS_LON` | ➖ | Ciudad del clima (default Monterrey) |
| `NOTIKAS_TZ` / `NOTIKAS_UTC_OFFSET` | ➖ | Zona horaria (default `America/Monterrey` / `-06:00`) |
| `NOTIKAS_MODEL` | ➖ | Modelo de Claude (default `claude-sonnet-4-6`) |

## Pruebas manuales

```bash
# Armar el borrador de hoy ahora (fase 1):
curl -H "x-admin-pin: $ADMIN_PIN" "https://TU-DOMINIO/api/cron-build?force=1"

# Publicar el episodio de hoy ahora (fase 2):
curl -H "x-admin-pin: $ADMIN_PIN" "https://TU-DOMINIO/api/cron-publish?force=1"

# Estado del panel (config, calendario, hoy, histórico):
curl -H "x-admin-pin: $ADMIN_PIN" "https://TU-DOMINIO/api/admin?days=14"
```

## Notas

- **Multi-fuente**: cada feed de Google Noticias agrega cientos de medios; el
  número `(N fuentes)` que ve Claude indica cuántos medios cubren la historia,
  para priorizar lo "más repetido".
- **Política**: está permitida; elige el rubro *Política* el día que la quieras.
- El audio se genera en la fase de publicación, así que refleja tus ediciones.
- Los secretos viven solo del lado servidor (funciones `api/`).

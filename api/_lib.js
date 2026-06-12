// Noti-KAS · api/_lib.js
// Núcleo compartido: catálogo de categorías, horario por día, recolección
// multi-fuente, clima, generación con Claude, guion, TTS, almacenamiento y
// las dos fases del flujo (buildDay = armar borrador, publishDay = publicar).
// Los archivos "_*.js" no son rutas en Vercel pero sí se empaquetan.

// ── Supabase ────────────────────────────────────────────────────────────────
export const SB  = process.env.SUPABASE_URL;
export const KEY = process.env.SUPABASE_SERVICE_KEY;
export const sbH = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
export const BUCKET = process.env.NOTIKAS_BUCKET || 'notikas';

async function sb(path, opts = {}) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...opts, headers: { ...sbH, ...(opts.headers || {}) } });
  return r;
}
async function sbJson(path, opts) { const r = await sb(path, opts); try { return await r.json(); } catch { return null; } }

export async function saveLog(type, status, summary, details = {}, messageId = null) {
  try {
    await sb('notikas_logs', { method: 'POST', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ type, message_id: messageId, status, summary, details, created_at: new Date().toISOString() }) });
  } catch {}
}

// ── Fecha (México) ──────────────────────────────────────────────────────────
const DIAS  = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
export const WEEKDAYS = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
export function mxNow() { return mxFor(new Date()); }
export function mxFor(date) {
  const tz  = process.env.NOTIKAS_TZ || 'America/Monterrey';
  const now = new Date(date.toLocaleString('en-US', { timeZone: tz }));
  const label = `${DIAS[now.getDay()]}, ${now.getDate()} de ${MESES[now.getMonth()]} de ${now.getFullYear()}`;
  return { now, weekday: now.getDay(), iso: isoOf(now), label: label.charAt(0).toUpperCase() + label.slice(1) };
}
export function isoOf(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

// ── Catálogo de categorías (rubros) ─────────────────────────────────────────
// type 'topic' usa el feed temático de Google Noticias; 'search' una búsqueda.
export const CATALOG = [
  { id:'nacional',     label:'Nacional (México)',     core:true, feed:{type:'topic', q:'NATION'} },
  { id:'politica',     label:'Política',              core:true, feed:{type:'search', q:'política México'} },
  { id:'internacional',label:'Internacional',         core:true, feed:{type:'topic', q:'WORLD'} },
  { id:'tecnologia',   label:'Tecnología',            core:true, feed:{type:'topic', q:'TECHNOLOGY'} },
  { id:'deportes',     label:'Deportes',              core:true, feed:{type:'topic', q:'SPORTS'} },
  { id:'espectaculos', label:'Espectáculos',          core:true, feed:{type:'topic', q:'ENTERTAINMENT'} },
  { id:'ciencia',      label:'Ciencia',               core:true, feed:{type:'topic', q:'SCIENCE'} },
  { id:'economia',     label:'Economía y negocios',   core:true, feed:{type:'topic', q:'BUSINESS'} },
  { id:'salud',        label:'Salud',                 core:true, feed:{type:'topic', q:'HEALTH'} },
  { id:'cultura',      label:'Cultura',               core:true, feed:{type:'search', q:'cultura México'} },
  { id:'seguridad',    label:'Seguridad',             core:true, feed:{type:'search', q:'seguridad México'} },
  { id:'medioambiente',label:'Medio ambiente',        core:true, feed:{type:'search', q:'medio ambiente México clima'} },
  // Sugerencias de tendencia (trending)
  { id:'ia',           label:'Inteligencia Artificial', trending:true, feed:{type:'search', q:'inteligencia artificial IA'} },
  { id:'finanzas',     label:'Finanzas y mercados',     trending:true, feed:{type:'search', q:'peso dólar bolsa mercados México'} },
  { id:'cripto',       label:'Criptomonedas',           trending:true, feed:{type:'search', q:'bitcoin criptomonedas'} },
  { id:'videojuegos',  label:'Videojuegos',             trending:true, feed:{type:'search', q:'videojuegos gaming'} },
  { id:'autos',        label:'Autos y movilidad',       trending:true, feed:{type:'search', q:'autos eléctricos movilidad'} },
  { id:'viral',        label:'Viral y tendencias',      trending:true, feed:{type:'search', q:'viral tendencia redes sociales'} },
  { id:'startups',     label:'Startups y emprendimiento', trending:true, feed:{type:'search', q:'startups emprendimiento México'} },
  { id:'espacio',      label:'Espacio y astronomía',    trending:true, feed:{type:'search', q:'espacio NASA astronomía'} },
  { id:'gastronomia',  label:'Gastronomía',             trending:true, feed:{type:'search', q:'gastronomía cocina México'} },
];
export const CAT_BY_ID = Object.fromEntries(CATALOG.map(c => [c.id, c]));
export const DEFAULT_CATEGORIES = ['nacional','politica','tecnologia','deportes','espectaculos'];

const GN = (path, extra='') => `https://news.google.com/rss/${path}?hl=es-419&gl=MX&ceid=MX:es-419${extra}`;
function feedUrl(cat) {
  const f = cat.feed;
  if (f.type === 'topic') return GN(`headlines/section/topic/${f.q}`);
  return GN('search', '&q=' + encodeURIComponent(`${f.q} when:1d`));
}

// ── Config y horario (en notikas_settings + notikas_day_plan) ───────────────
export async function getSetting(key, fallback = null) {
  const rows = await sbJson(`notikas_settings?key=eq.${encodeURIComponent(key)}&select=value&limit=1`);
  if (Array.isArray(rows) && rows[0]) { try { return JSON.parse(rows[0].value); } catch { return rows[0].value; } }
  return fallback;
}
export async function setSetting(key, value) {
  const body = JSON.stringify({ key, value: JSON.stringify(value), updated_at: new Date().toISOString() });
  await sb(`notikas_settings?on_conflict=key`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body });
}
export async function getWeeklySchedule() {
  const w = await getSetting('weekly_schedule', null);
  if (w && typeof w === 'object') return w;
  // default: mismas categorías todos los días
  const def = {}; for (let i = 0; i < 7; i++) def[i] = [...DEFAULT_CATEGORIES];
  return def;
}
export async function getOverride(iso) {
  const rows = await sbJson(`notikas_day_plan?the_date=eq.${iso}&select=categories,note&limit=1`);
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}
export async function resolveCategories(iso, weekday) {
  const ov = await getOverride(iso);
  if (ov && Array.isArray(ov.categories) && ov.categories.length) return ov.categories;
  const weekly = await getWeeklySchedule();
  const list = weekly[weekday] || weekly[String(weekday)] || DEFAULT_CATEGORIES;
  return Array.isArray(list) && list.length ? list : DEFAULT_CATEGORIES;
}

// ── Recolección de noticias por categoría ───────────────────────────────────
function decodeXml(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&apos;/g,"'");
}
function parseItems(xml) {
  const items = []; const re = /<item>([\s\S]*?)<\/item>/g; let m;
  while ((m = re.exec(xml)) && items.length < 30) {
    const b = m[1];
    let title = decodeXml((b.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').trim();
    let src   = decodeXml((b.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '').trim();
    const dash = title.lastIndexOf(' - ');
    if (dash > 15) { const suf = title.slice(dash + 3).trim(); if (suf.length <= 40) { if (!src) src = suf; title = title.slice(0, dash).trim(); } }
    if (title) items.push({ title, source: src || 'medio' });
  }
  return items;
}
function norm(t) { return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim(); }
function clusterize(items) {
  const STOP = new Set(['de','la','el','en','y','a','los','las','del','que','con','por','para','un','una','su','al','se','lo','es','como','mas','más','tras','sobre','su','sus','le']);
  const clusters = [];
  for (const it of items) {
    const words = new Set(norm(it.title).split(' ').filter(w => w.length > 3 && !STOP.has(w)));
    let best = null, bestScore = 0;
    for (const c of clusters) {
      const inter = [...words].filter(w => c.words.has(w)).length;
      const score = inter / Math.max(1, Math.min(words.size, c.words.size));
      if (score > bestScore) { bestScore = score; best = c; }
    }
    if (best && bestScore >= 0.5) { best.titles.push(it.title); best.sources.add(it.source); words.forEach(w => best.words.add(w)); }
    else clusters.push({ titles: [it.title], sources: new Set([it.source]), words });
  }
  return clusters.map(c => ({ titular: c.titles[0], fuentes: [...c.sources], cobertura: c.sources.size }))
    .sort((a, b) => b.cobertura - a.cobertura);
}
export async function fetchNewsFor(categoryIds) {
  const cats = categoryIds.map(id => CAT_BY_ID[id]).filter(Boolean);
  const results = await Promise.allSettled(cats.map(async cat => {
    const r = await fetch(feedUrl(cat), { headers: { 'User-Agent': 'Mozilla/5.0 NotiKAS/1.0' } });
    if (!r.ok) throw new Error(`${cat.id} ${r.status}`);
    return { id: cat.id, label: cat.label, clusters: clusterize(parseItems(await r.text())).slice(0, 8) };
  }));
  const byId = {}; const fuentes = new Set();
  results.forEach(res => { if (res.status === 'fulfilled') { byId[res.value.id] = res.value; res.value.clusters.forEach(c => c.fuentes.forEach(f => fuentes.add(f))); } });
  return { byId, totalMedios: fuentes.size };
}

// ── Clima (Open-Meteo) ──────────────────────────────────────────────────────
const WCODE = {0:'despejado',1:'mayormente despejado',2:'parcialmente nublado',3:'nublado',45:'neblina',48:'neblina',51:'llovizna ligera',53:'llovizna',55:'llovizna intensa',61:'lluvia ligera',63:'lluvia',65:'lluvia fuerte',71:'nieve ligera',73:'nieve',75:'nieve intensa',80:'chubascos',81:'chubascos',82:'chubascos fuertes',95:'tormenta',96:'tormenta con granizo',99:'tormenta fuerte'};
export async function fetchWeather() {
  try {
    const lat = process.env.NOTIKAS_LAT || '25.6866', lon = process.env.NOTIKAS_LON || '-100.3161';
    const city = process.env.NOTIKAS_CITY || 'Monterrey', tz = process.env.NOTIKAS_TZ || 'America/Monterrey';
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=${encodeURIComponent(tz)}&forecast_days=1`);
    if (!r.ok) return null;
    const d = (await r.json()).daily; if (!d) return null;
    const desc = WCODE[d.weather_code[0]] || 'variable', max = Math.round(d.temperature_2m_max[0]), min = Math.round(d.temperature_2m_min[0]), pp = d.precipitation_probability_max?.[0] ?? 0;
    return `${city}: ${desc}, máxima ${max}° y mínima ${min}°` + (pp >= 30 ? `, ${pp}% de probabilidad de lluvia` : '');
  } catch { return null; }
}

// ── Generación de contenido con Claude ──────────────────────────────────────
export async function generateContent(dateLabel, categoryIds) {
  const cats = categoryIds.map(id => CAT_BY_ID[id]).filter(Boolean);
  const [news, clima] = await Promise.all([fetchNewsFor(categoryIds), fetchWeather()]);

  const digest = cats.map(cat => {
    const data = news.byId[cat.id];
    const lines = data?.clusters?.length
      ? data.clusters.map(c => `- (${c.cobertura} fuentes: ${c.fuentes.slice(0,4).join(', ')}) ${c.titular}`).join('\n')
      : '- (sin titulares recolectados hoy)';
    return `### ${cat.label} [id:${cat.id}]\n${lines}`;
  }).join('\n\n');

  const orden = cats.map((c,i) => `${i+1}. ${c.label}`).join('\n');
  const sys = 'Eres el editor y guionista de "Noti-KAS", un noticiero diario en español de México: ingenioso, claro, ágil y neutral. Respondes SOLO con JSON válido, sin markdown.';
  const user = `Hoy es ${dateLabel}.

Titulares reales recolectados hoy de VARIAS fuentes (Google Noticias México). El número entre paréntesis = cuántos medios cubren la misma historia (más fuentes = más relevante / "más repetida"):

${digest}

${clima ? `Pronóstico del clima de hoy: ${clima}` : ''}

Arma el episodio de hoy con EXACTAMENTE ${cats.length} noticias, una por cada rubro y EN ESTE ORDEN:
${orden}

Devuelve SOLO este JSON:
{
  "titular": "Frase que resuma el día (máx 12 palabras)",
  "noticias": [
    {"tipo":"noticia","categoria":"<etiqueta del rubro>","titulo":"...","resumen":"2-3 frases claras y neutrales","fuentes":["Medio1","Medio2"]}
  ],
  "tip_tecnologia": "Tip rápido y accionable de tecnología (1-2 frases)",
  "tip_salud": "Tip rápido y accionable de salud (1-2 frases)",
  "clima": "${clima ? 'Reescribe el clima de hoy en una frase amable' : 'Una frase general para cuidar el día'}",
  "frase": {"texto":"Frase motivacional del día","autor":"Autor real"},
  "dato_curioso": "Dato curioso interesante (1-2 frases)",
  "reflexion": "Frase de reflexión final, ingeniosa y aplicable, que ENGLOBE 2-3 (o todas) las noticias y tips del día"
}

REGLAS:
1. "noticias" debe tener EXACTAMENTE ${cats.length} elementos, en el orden indicado, usando la etiqueta del rubro en "categoria".
2. Para cada rubro elige la historia de MAYOR cobertura (más fuentes). La política SÍ está permitida cuando el rubro la incluya; mantén tono neutral e informativo.
3. Si un rubro no tiene noticia sólida hoy, sustitúyelo por un Tip útil relacionado: "tipo":"tip", "titulo" el tema, "resumen" el tip, "fuentes":[].
4. En "fuentes" usa los nombres reales de los medios que aparecen en los titulares.
5. No inventes datos que no estén en los titulares; si dudas, sé general. Español de México, para leerse en voz alta.`;

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.NOTIKAS_MODEL || 'claude-sonnet-4-6', max_tokens: 2500, system: sys, messages: [{ role: 'user', content: user }] }),
  });
  const cd = await r.json();
  const text = cd.content?.[0]?.text;
  if (!text) throw new Error('Claude no devolvió texto: ' + JSON.stringify(cd.error || cd).slice(0, 300));
  const raw = text.replace(/```json\s*/gi,'').replace(/```\s*/g,'').trim();
  let content; try { content = JSON.parse(raw); } catch { content = JSON.parse(raw.match(/\{[\s\S]*\}/)[0]); }
  content._meta = { totalMedios: news.totalMedios, categorias: categoryIds };
  return content;
}

// ── Guion para TTS ──────────────────────────────────────────────────────────
export function buildScript(c, dateLabel, epNum) {
  const intro = `Buenos días. Esto es Noti-KAS, tu resumen diario de noticias, tips y buena vibra. Episodio ${epNum}. ${dateLabel}.`;
  const lead = c.titular ? `Hoy: ${c.titular}.` : '';
  const noticias = (c.noticias || []).map((n, i) => {
    const et = n.tipo === 'tip' ? `Tip del día sobre ${n.categoria}` : n.categoria;
    return `${i + 1}. ${et}. ${n.titulo}. ${n.resumen}`;
  }).join('\n\n');
  const tips = [c.tip_tecnologia ? `Tip de tecnología: ${c.tip_tecnologia}` : '', c.tip_salud ? `Tip de salud: ${c.tip_salud}` : ''].filter(Boolean).join('\n\n');
  const clima = c.clima ? `El clima de hoy. ${c.clima}.` : '';
  const frase = c.frase?.texto ? `La frase del día. ${c.frase.texto}${c.frase.autor ? `, de ${c.frase.autor}` : ''}.` : '';
  const dato = c.dato_curioso ? `Y un dato curioso. ${c.dato_curioso}` : '';
  const cierre = c.reflexion ? `Para llevarte el día: ${c.reflexion} Nos escuchamos mañana en Noti-KAS.` : `Que tengas un excelente día. Nos escuchamos mañana en Noti-KAS.`;
  return [intro, lead, noticias, tips, clima, frase, dato, cierre].filter(Boolean).join('\n\n');
}

// ── TTS: ElevenLabs con respaldo a OpenAI ───────────────────────────────────
export async function synthesize(script, voice = {}) {
  const voiceId = voice.id || process.env.ELEVENLABS_VOICE_ID;
  if (voiceId && process.env.ELEVENLABS_API_KEY) {
    const el = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: script, model_id: 'eleven_multilingual_v2', voice_settings: { stability: voice.stab ?? 0.5, similarity_boost: voice.sim ?? 0.8, style: voice.style ?? 0.2, use_speaker_boost: true } }),
    });
    if (el.ok) return { buffer: Buffer.from(await el.arrayBuffer()), source: 'elevenlabs' };
  }
  if (process.env.OPENAI_API_KEY) {
    const oa = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'tts-1-hd', input: script, voice: process.env.OPENAI_TTS_VOICE || 'onyx', speed: 1.05 }),
    });
    if (oa.ok) return { buffer: Buffer.from(await oa.arrayBuffer()), source: 'openai' };
    throw new Error('OpenAI TTS falló: ' + (await oa.text()).slice(0, 200));
  }
  throw new Error('Sin proveedor de TTS (configura ELEVENLABS_VOICE_ID/ELEVENLABS_API_KEY u OPENAI_API_KEY).');
}
export async function storeBuffer(filename, buffer, contentType, cache = '3600') {
  const up = await fetch(`${SB}/storage/v1/object/${BUCKET}/${filename}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': contentType, 'Cache-Control': cache, 'x-upsert': 'true' }, body: buffer });
  if (!up.ok) throw new Error('Storage: ' + (await up.text()).slice(0, 200));
  return `${SB}/storage/v1/object/public/${BUCKET}/${filename}`;
}

// ── Fase 1: armar borrador (status 'review') ────────────────────────────────
export async function buildDay({ iso, label, categories, force = false }) {
  const exist = await sbJson(`notikas_messages?scheduled_date=eq.${iso}&select=id,status,edited&limit=1`);
  const cur = Array.isArray(exist) && exist[0];
  if (cur && cur.edited && !force) {
    await saveLog('build', 'success', `Borrador de ${label} ya editado a mano — no se regenera`, {}, cur.id);
    return { id: cur.id, skipped: true };
  }
  const content = await generateContent(label, categories);
  // Ventana de revisión: hasta las 04:15 locales (hora de publicación).
  const reviewUntil = publishTimeIso(iso);
  const payload = { scheduled_date: iso, date_label: label, content, categories, status: 'review', edited: false, review_until: reviewUntil, updated_at: new Date().toISOString() };
  let msg;
  if (cur) {
    msg = (await sbJson(`notikas_messages?id=eq.${cur.id}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload) }))?.[0];
  } else {
    msg = (await sbJson('notikas_messages', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ ...payload, created_at: new Date().toISOString() }) }))?.[0];
  }
  await saveLog('build', 'success', `Borrador armado para ${label} (${categories.length} rubros, ${content?._meta?.totalMedios} medios)`, { categories }, msg?.id);
  return { id: msg?.id, content, status: 'review', review_until: reviewUntil };
}

// ── Fase 2: publicar (genera audio + episodio) ──────────────────────────────
export async function publishDay({ iso, label, force = false }) {
  const rows = await sbJson(`notikas_messages?scheduled_date=eq.${iso}&select=*&limit=1`);
  const msg = Array.isArray(rows) && rows[0];
  if (!msg) { await saveLog('publish', 'error', `No hay borrador para ${label}`, {}); return { error: 'no_draft' }; }
  if (msg.status === 'held' && !force) { await saveLog('publish', 'success', `Publicación en pausa (hold) para ${label} — omitido`, {}, msg.id); return { skipped: true, reason: 'held' }; }

  const existingEp = await sbJson(`notikas_episodes?message_id=eq.${msg.id}&select=id,episode_num&limit=1`);
  if (Array.isArray(existingEp) && existingEp[0] && !force) {
    await sb(`notikas_messages?id=eq.${msg.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'published' }) });
    return { skipped: true, reason: 'already_published', episode_num: existingEp[0].episode_num };
  }

  const numRows = await sbJson('notikas_episodes?select=episode_num&order=episode_num.desc&limit=1');
  const epNum = ((Array.isArray(numRows) && numRows[0]?.episode_num) || 0) + 1;
  const script = buildScript(msg.content, label, epNum);
  const { buffer, source } = await synthesize(script);
  const fsz = buffer.length, dur = Math.round((fsz * 8) / 128000);
  const audioUrl = await storeBuffer(`ep-${String(epNum).padStart(4,'0')}-${iso}.mp3`, buffer, 'audio/mpeg', '3600');
  const ep = (await sbJson('notikas_episodes', { method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ message_id: msg.id, title: `Ep. ${epNum} — ${label}`, audio_url: audioUrl, duration_s: dur, file_size_b: fsz, episode_num: epNum }) }))?.[0];
  await sb(`notikas_messages?id=eq.${msg.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'published' }) });
  await saveLog('publish', 'success', `Ep. ${epNum} publicado vía ${source} (${Math.round(fsz/1024)} KB)`, { audioUrl }, msg.id);
  return { episode_num: epNum, audioUrl, source, duration_s: dur };
}

// 04:15 hora local del día `iso`, expresado en ISO (para el contador de revisión).
function publishTimeIso(iso) {
  const offset = process.env.NOTIKAS_UTC_OFFSET || '-06:00'; // Monterrey (sin horario de verano)
  return `${iso}T04:15:00${offset}`;
}

export function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c])); }

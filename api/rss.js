// Noti-KAS · api/rss.js
// Feed RSS público (sin auth), compatible con Apple Podcasts, Spotify, Amazon, YouTube Music.
import { SB, KEY, esc } from './_lib.js';

export default async function handler(req, res) {
  try {
    const r = await fetch(
      `${SB}/rest/v1/notikas_episodes?select=*,notikas_messages(content,date_label)&order=published_at.desc&limit=100`,
      { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } }
    );
    const episodes = await r.json();

    const base   = (process.env.NOTIKAS_BASE_URL || `https://${req.headers.host}`).replace(/\/$/, '');
    const title  = process.env.NOTIKAS_TITLE  || 'Noti-KAS';
    const author = process.env.NOTIKAS_AUTHOR || 'Angel De León';
    const email  = process.env.NOTIKAS_EMAIL  || 'anvir.lennon@gmail.com';
    const desc   = 'Tu noticiero diario en automático: lo más relevante de México y el mundo —nacional, tecnología, deportes y espectáculos—, tips de tecnología y salud, el clima, una frase y un dato curioso, con una reflexión para tu día.';
    const cover  = process.env.NOTIKAS_COVER_IMAGE
      || `${SB}/storage/v1/object/public/${process.env.NOTIKAS_BUCKET || 'notikas'}/cover.png`;
    const now = new Date().toUTCString();

    const items = (Array.isArray(episodes) ? episodes : []).filter(e => e.audio_url).map(ep => {
      const pub = new Date(ep.published_at).toUTCString();
      const d   = buildDesc(ep.notikas_messages?.content);
      return `
    <item>
      <title>${esc(ep.title)}</title>
      <description>${esc(d)}</description>
      <itunes:summary>${esc(d)}</itunes:summary>
      <content:encoded><![CDATA[${d.replace(/\n/g, '<br>')}]]></content:encoded>
      <pubDate>${pub}</pubDate>
      <guid isPermaLink="false">notikas-ep-${ep.id}</guid>
      <enclosure url="${esc(ep.audio_url)}" length="${ep.file_size_b || 0}" type="audio/mpeg"/>
      <itunes:duration>${fmt(ep.duration_s || 0)}</itunes:duration>
      <itunes:episode>${ep.episode_num}</itunes:episode>
      <itunes:episodeType>full</itunes:episodeType>
      <itunes:explicit>false</itunes:explicit>
      <itunes:image href="${esc(ep.image_url || cover)}"/>
    </item>`;
    }).join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
  xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
  xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:googleplay="http://www.google.com/schemas/play-podcasts/1.0">
  <channel>
    <title>${esc(title)}</title>
    <link>${base}</link>
    <description>${esc(desc)}</description>
    <language>es-mx</language>
    <lastBuildDate>${now}</lastBuildDate>
    <managingEditor>${esc(email)} (${esc(author)})</managingEditor>
    <itunes:author>${esc(author)}</itunes:author>
    <itunes:email>${esc(email)}</itunes:email>
    <itunes:summary>${esc(desc)}</itunes:summary>
    <itunes:category text="News">
      <itunes:category text="Daily News"/>
    </itunes:category>
    <itunes:explicit>false</itunes:explicit>
    <itunes:type>episodic</itunes:type>
    <itunes:image href="${cover}"/>
    <googleplay:image href="${cover}"/>
    <googleplay:author>${esc(author)}</googleplay:author>
    <image><url>${cover}</url><title>${esc(title)}</title><link>${base}</link></image>
${items}
  </channel>
</rss>`;

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    return res.status(200).send(xml);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

function buildDesc(c) {
  if (!c) return 'Episodio diario de Noti-KAS.';
  const noticias = (c.noticias || []).map((n, i) => {
    const et = n.tipo === 'tip' ? `💡 Tip rápido — ${n.categoria}` : `📰 ${n.categoria}`;
    return `${i + 1}. ${et}: ${n.titulo}\n${n.resumen}`;
  }).join('\n\n');
  const tips = [
    c.tip_tecnologia ? `💻 Tip de tecnología: ${c.tip_tecnologia}` : '',
    c.tip_salud ? `🩺 Tip de salud: ${c.tip_salud}` : '',
  ].filter(Boolean).join('\n');
  return [
    c.titular ? `🗞️ ${c.titular}` : '',
    noticias,
    tips,
    c.clima ? `🌤️ Clima: ${c.clima}` : '',
    c.frase?.texto ? `✨ Frase del día: "${c.frase.texto}" — ${c.frase.autor || ''}` : '',
    c.dato_curioso ? `🤓 Dato curioso: ${c.dato_curioso}` : '',
    c.reflexion ? `🧭 Reflexión: ${c.reflexion}` : '',
  ].filter(Boolean).join('\n\n').trim();
}

function fmt(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}` : `${m}:${String(sec).padStart(2,'0')}`;
}

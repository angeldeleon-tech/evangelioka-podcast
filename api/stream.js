// Noti-KAS · api/stream.js
// Proxy de audio con soporte de Range (necesario para seek y Safari).
// GET /api/stream?id=<episodeId>
import { SB, sbH } from './_lib.js';

export default async function handler(req, res) {
  const id = req.query?.id;
  if (!id) return res.status(400).json({ error: 'Falta id' });

  try {
    const r = await fetch(`${SB}/rest/v1/notikas_episodes?id=eq.${id}&select=audio_url&limit=1`, { headers: sbH });
    const ep = (await r.json())?.[0];
    if (!ep?.audio_url) return res.status(404).json({ error: 'Episodio no encontrado' });

    const range = req.headers['range'];
    const upstream = await fetch(ep.audio_url, { headers: range ? { Range: range } : {} });
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    ['content-length', 'content-range'].forEach(h => {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    });
    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.end(buf);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

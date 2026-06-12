// Noti-KAS · api/cron-publish.js  (Fase 2 — ≈ 4:15 a.m. Monterrey)
// Publica el borrador de hoy: genera audio (con el contenido posiblemente
// editado durante la ventana) y crea el episodio. Si está en pausa (hold), omite.
import { mxNow, publishDay, saveLog } from './_lib.js';

export default async function handler(req, res) {
  if (!authorized(req)) return res.status(401).json({ ok: false, error: 'No autorizado' });
  const { iso, label } = mxNow();
  try {
    const force = req.query?.force === '1' || req.body?.force === true;
    const r = await publishDay({ iso, label, force });
    return res.status(200).json({ ok: true, phase: 'publish', date: label, ...r });
  } catch (err) {
    await saveLog('publish', 'error', `Excepción: ${err.message}`, { stack: err.stack });
    return res.status(500).json({ ok: false, error: err.message });
  }
}

function authorized(req) {
  const auth = req.headers['authorization'] || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const cron = req.headers['x-cron-secret'] || req.query?.secret || bearer;
  const pin = req.headers['x-admin-pin'];
  return (cron && cron === process.env.CRON_SECRET) || (pin && pin === process.env.ADMIN_PIN);
}

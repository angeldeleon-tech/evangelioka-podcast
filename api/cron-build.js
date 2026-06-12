// Noti-KAS · api/cron-build.js  (Fase 1 — ≈ 3:00 a.m. Monterrey)
// Investiga y arma el BORRADOR del día (status 'review'). No publica audio:
// deja una ventana para revisar/editar antes de la fase de publicación.
import { mxNow, resolveCategories, buildDay, saveLog } from './_lib.js';

export default async function handler(req, res) {
  if (!authorized(req)) return res.status(401).json({ ok: false, error: 'No autorizado' });
  const { iso, label, weekday } = mxNow();
  try {
    const categories = await resolveCategories(iso, weekday);
    const force = req.query?.force === '1' || req.body?.force === true;
    const r = await buildDay({ iso, label, categories, force });
    return res.status(200).json({ ok: true, phase: 'build', date: label, categories, ...r });
  } catch (err) {
    await saveLog('build', 'error', `Excepción: ${err.message}`, { stack: err.stack });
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

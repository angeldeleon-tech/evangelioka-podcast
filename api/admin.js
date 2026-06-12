// Noti-KAS · api/admin.js
// Backend del panel: configuración de rubros por día, calendario, histórico,
// ventana de revisión (ver/editar/pausar/publicar). Protegido por ADMIN_PIN.
import {
  SB, sbH, CATALOG, CAT_BY_ID, WEEKDAYS, DEFAULT_CATEGORIES,
  mxNow, mxFor, isoOf, getWeeklySchedule, setSetting, getSetting,
  resolveCategories, buildDay, publishDay, fetchNewsFor,
} from './_lib.js';

const J = (path, opts) => fetch(`${SB}/rest/v1/${path}`, { ...opts, headers: { ...sbH, ...(opts?.headers || {}) } }).then(r => r.json()).catch(() => null);

export default async function handler(req, res) {
  const pin = req.headers['x-admin-pin'] || req.query?.pin;
  if (!pin || pin !== process.env.ADMIN_PIN) return res.status(401).json({ ok: false, error: 'PIN inválido' });

  try {
    if (req.method === 'GET') return res.status(200).json(await getState(req));

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = body.action || req.query?.action;
    switch (action) {
      case 'save_weekly': {
        await setSetting('weekly_schedule', sanitizeWeekly(body.weekly));
        return res.status(200).json({ ok: true });
      }
      case 'save_override': {
        const cats = (body.categories || []).filter(id => CAT_BY_ID[id]);
        await J(`notikas_day_plan?on_conflict=the_date`, {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ the_date: body.iso, categories: cats, note: body.note || null, updated_at: new Date().toISOString() }),
        });
        return res.status(200).json({ ok: true });
      }
      case 'clear_override': {
        await fetch(`${SB}/rest/v1/notikas_day_plan?the_date=eq.${body.iso}`, { method: 'DELETE', headers: sbH });
        return res.status(200).json({ ok: true });
      }
      case 'save_draft': {
        await J(`notikas_messages?scheduled_date=eq.${body.iso}`, {
          method: 'PATCH', headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ content: body.content, edited: true, updated_at: new Date().toISOString() }),
        });
        return res.status(200).json({ ok: true });
      }
      case 'set_status': {
        const status = body.status === 'held' ? 'held' : 'review';
        await J(`notikas_messages?scheduled_date=eq.${body.iso}`, {
          method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status }),
        });
        return res.status(200).json({ ok: true, status });
      }
      case 'regenerate': {
        const { iso, label, weekday } = body.iso ? mxFor(new Date(body.iso + 'T12:00:00')) : mxNow();
        const cats = (body.categories && body.categories.length) ? body.categories.filter(id => CAT_BY_ID[id]) : await resolveCategories(iso, weekday);
        const r = await buildDay({ iso, label, categories: cats, force: true });
        return res.status(200).json({ ok: true, ...r });
      }
      case 'publish_now': {
        const { iso, label } = body.iso ? mxFor(new Date(body.iso + 'T12:00:00')) : mxNow();
        const r = await publishDay({ iso, label });
        return res.status(200).json({ ok: true, ...r });
      }
      case 'preview_raw': {
        const cats = (body.categories || DEFAULT_CATEGORIES).filter(id => CAT_BY_ID[id]);
        return res.status(200).json({ ok: true, ...(await fetchNewsFor(cats)) });
      }
      default:
        return res.status(400).json({ ok: false, error: 'Acción desconocida' });
    }
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

async function getState(req) {
  const days = Math.min(parseInt(req.query?.days || '14', 10), 30);
  const weekly = await getWeeklySchedule();
  const reviewMinutes = await getSetting('review_minutes', 75);

  // Calendario: próximos N días con sus rubros resueltos.
  const overridesRows = await J(`notikas_day_plan?select=the_date,categories,note`) || [];
  const overrides = Object.fromEntries((overridesRows || []).map(o => [o.the_date, o]));
  const msgRows = await J(`notikas_messages?select=scheduled_date,status,edited,review_until,categories,notikas_episodes(episode_num)&order=scheduled_date.desc&limit=60`) || [];
  const msgByDate = Object.fromEntries((msgRows || []).map(m => [m.scheduled_date, m]));

  const calendar = [];
  const nowReal = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(nowReal.getTime() + i * 86400000);
    const info = mxFor(d);
    const ov = overrides[info.iso];
    const cats = ov && ov.categories?.length ? ov.categories : (weekly[info.weekday] || weekly[String(info.weekday)] || DEFAULT_CATEGORIES);
    const msg = msgByDate[info.iso];
    calendar.push({
      iso: info.iso, label: info.label, weekday: info.weekday, weekdayName: WEEKDAYS[info.weekday],
      categories: cats, categoryLabels: cats.map(id => CAT_BY_ID[id]?.label || id),
      hasOverride: !!ov, note: ov?.note || null,
      status: msg?.status || null, edited: !!msg?.edited, episode_num: msg?.notikas_episodes?.[0]?.episode_num || null,
    });
  }

  // Borrador de hoy (si existe).
  const todayIso = calendar[0]?.iso || mxNow().iso;
  const todayRows = await J(`notikas_messages?scheduled_date=eq.${todayIso}&select=*,notikas_episodes(episode_num,audio_url,duration_s)&limit=1`);
  const today = Array.isArray(todayRows) && todayRows[0] ? todayRows[0] : null;

  // Histórico.
  const history = (msgRows || []).map(m => ({
    iso: m.scheduled_date, status: m.status, edited: m.edited,
    categories: (m.categories || []).map(id => CAT_BY_ID[id]?.label || id),
    episode_num: m.notikas_episodes?.[0]?.episode_num || null,
  }));

  return { ok: true, catalog: CATALOG.map(({ id, label, core, trending }) => ({ id, label, core: !!core, trending: !!trending })), weekly, reviewMinutes, weekdays: WEEKDAYS, calendar, today, history };
}

function sanitizeWeekly(w) {
  const out = {};
  for (let i = 0; i < 7; i++) {
    const list = (w?.[i] || w?.[String(i)] || []).filter(id => CAT_BY_ID[id]);
    out[i] = list.length ? list : DEFAULT_CATEGORIES;
  }
  return out;
}

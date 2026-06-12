// Noti-KAS · api/latest.js
// Página pública (sin PIN): episodio de hoy + archivo + suscripción RSS.
import { SB, sbH, esc } from './_lib.js';

export default async function handler(req, res) {
  const base      = (process.env.NOTIKAS_BASE_URL || `https://${req.headers.host}`).replace(/\/$/, '');
  const baseNoSch = base.replace(/^https?:\/\//, '');
  const rssUrl    = `${base}/api/rss`;
  const appleUrl  = `podcast://${baseNoSch}/api/rss`;
  const title     = process.env.NOTIKAS_TITLE || 'Noti-KAS';

  const shell = (inner) => `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)} · Noticiero diario</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
 :root{--bg:#0a0e14;--surface:#121822;--surface2:#1a2330;--border:#222d3d;--accent:#3da9fc;--accent2:#ff5470;--text:#e7eef7;--muted:#8a98ab}
 *{box-sizing:border-box;margin:0;padding:0}
 body{background:var(--bg);color:var(--text);font-family:'Inter',system-ui,sans-serif;font-size:16px;line-height:1.5;min-height:100dvh}
 .wrap{max-width:700px;margin:0 auto;padding:1.25rem 1.1rem 4rem}
 header{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:.6rem;margin:-1.25rem -1.1rem 0;padding:calc(.8rem + env(safe-area-inset-top)) 1.1rem .8rem;background:rgba(10,14,20,.88);backdrop-filter:blur(12px);border-bottom:1px solid var(--border)}
 .logo{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:1.15rem;letter-spacing:-.02em;color:var(--text)}
 .logo b{color:var(--accent)}
 .dot{width:.5rem;height:.5rem;border-radius:50%;background:var(--accent2);box-shadow:0 0 10px var(--accent2)}
 .tag{color:var(--muted);font-size:.85rem}
 .card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:1.1rem;margin-top:1.1rem}
 .featured{background:linear-gradient(160deg,#15202e,#121822)}
 .ep-title{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:1.05rem;margin-bottom:.7rem;color:var(--text)}
 audio{width:100%;margin:.3rem 0 .2rem;filter:saturate(.9)}
 h2{font-family:'Space Grotesk',sans-serif;font-size:.75rem;letter-spacing:.14em;color:var(--muted);text-transform:uppercase;margin:2rem 0 .5rem}
 .row{padding:.85rem 0;border-bottom:1px solid var(--border)}
 .row:last-child{border-bottom:none}
 .row .t{font-weight:600;font-size:.95rem;margin-bottom:.5rem;color:var(--text)}
 .block{margin-top:.9rem;padding-top:.9rem;border-top:1px solid var(--border)}
 .lbl{display:inline-block;font-family:'Space Grotesk',sans-serif;font-size:.68rem;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);background:rgba(61,169,252,.1);border:1px solid rgba(61,169,252,.25);padding:.15rem .5rem;border-radius:999px;margin-bottom:.35rem}
 .lbl.tip{color:#ffd166;background:rgba(255,209,102,.1);border-color:rgba(255,209,102,.25)}
 .n-title{font-weight:600;margin:.2rem 0}
 .n-sum{color:#cdd6e3;font-size:.92rem}
 .src{color:var(--muted);font-size:.78rem;margin-top:.2rem}
 .meta{color:var(--muted);font-size:.9rem;margin:.2rem 0}
 .meta b{color:var(--text);font-weight:600}
 .sub-btns{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.8rem}
 .btn{display:inline-block;background:var(--surface2);border:1px solid var(--border);color:var(--text);padding:.55rem 1rem;border-radius:9px;font-size:.82rem;font-weight:600;cursor:pointer;text-decoration:none}
 .btn:hover{border-color:var(--accent)}
 .rss-url{display:block;margin-top:.7rem;background:var(--bg);border:1px solid var(--border);color:var(--muted);padding:.6rem .8rem;border-radius:8px;font-size:.78rem;word-break:break-all;font-family:ui-monospace,monospace}
 .hint{color:var(--muted);font-size:.82rem;margin-top:.6rem}
 footer{text-align:center;color:var(--muted);font-size:.8rem;margin-top:2.5rem}
</style></head>
<body><div class="wrap">${inner}</div>
<script>
 function copyRss(){navigator.clipboard.writeText(${JSON.stringify(rssUrl)}).then(()=>{var b=document.getElementById('cp');b.textContent='✓ Copiado';setTimeout(()=>b.textContent='Copiar liga RSS',2000);});}
</script>
</body></html>`;

  const head = `<header><span class="dot"></span><div><div class="logo">Noti<b>-KAS</b></div></div><div class="tag" style="margin-left:auto">Noticiero diario automático</div></header>`;

  const subscribeCard = `
   <div class="card">
     <div class="ep-title">Suscríbete</div>
     <div class="tag">Recibe el episodio cada mañana en tu app de podcasts.</div>
     <div class="sub-btns">
       <a class="btn" href="${esc(appleUrl)}">Apple Podcasts</a>
       <button class="btn" id="cp" onclick="copyRss()">Copiar liga RSS</button>
       <a class="btn" href="${esc(rssUrl)}" target="_blank" rel="noopener">Ver RSS</a>
     </div>
     <code class="rss-url">${esc(rssUrl)}</code>
     <div class="hint">Pega esta liga en Apple Podcasts, Overcast, Pocket Casts o AntennaPod. También sirve para registrar el show en Spotify, Amazon y YouTube Music.</div>
   </div>`;

  try {
    const r = await fetch(`${SB}/rest/v1/notikas_episodes?select=id,title,audio_url,image_url,episode_num,notikas_messages(content)&order=episode_num.desc&limit=60`, { headers: sbH });
    const eps = await r.json();
    const list = (Array.isArray(eps) ? eps : []).filter(e => e.audio_url);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    if (!list.length) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).send(shell(`${head}<div class="card featured"><div class="tag">Aún no hay episodios publicados. Vuelve mañana temprano.</div></div>${subscribeCard}`));
    }

    const top = list[0];
    const featured = `
     <div class="card featured">
       <div class="ep-title">${esc(top.title || `Episodio ${top.episode_num || ''}`)}</div>
       <audio controls preload="metadata" src="/api/stream?id=${esc(top.id)}"></audio>
       ${contentHtml(top.notikas_messages?.content)}
     </div>`;

    const archive = list.slice(1).length ? `<h2>Episodios anteriores</h2>` + list.slice(1).map(ep => `
     <article class="row">
       <div class="t">${esc(ep.title || `Episodio ${ep.episode_num || ''}`)}</div>
       <audio controls preload="none" src="/api/stream?id=${esc(ep.id)}"></audio>
       ${contentHtml(ep.notikas_messages?.content)}
     </article>`).join('') : '';

    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).send(shell(`${head}${featured}${subscribeCard}${archive}<footer>Cada mañana contigo · ${esc(title)}</footer>`));
  } catch (err) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).send(shell(`${head}<div class="card"><div class="tag">Error cargando los episodios.</div></div>`));
  }
}

function contentHtml(c) {
  if (!c) return '';
  const noticias = (c.noticias || []).map(n => {
    const tip = n.tipo === 'tip';
    return `<div class="block">
      <span class="lbl ${tip ? 'tip' : ''}">${tip ? '💡 Tip rápido · ' : ''}${esc(n.categoria || '')}</span>
      <div class="n-title">${esc(n.titulo || '')}</div>
      <div class="n-sum">${esc(n.resumen || '')}</div>
      ${Array.isArray(n.fuentes) && n.fuentes.length ? `<div class="src">Fuentes: ${esc(n.fuentes.join(', '))}</div>` : ''}
    </div>`;
  }).join('');
  const extras = `<div class="block">
    ${c.tip_tecnologia ? `<div class="meta"><b>💻 Tip de tecnología:</b> ${esc(c.tip_tecnologia)}</div>` : ''}
    ${c.tip_salud ? `<div class="meta"><b>🩺 Tip de salud:</b> ${esc(c.tip_salud)}</div>` : ''}
    ${c.clima ? `<div class="meta"><b>🌤️ Clima:</b> ${esc(c.clima)}</div>` : ''}
    ${c.frase?.texto ? `<div class="meta"><b>✨ Frase:</b> "${esc(c.frase.texto)}" — ${esc(c.frase.autor || '')}</div>` : ''}
    ${c.dato_curioso ? `<div class="meta"><b>🤓 Dato curioso:</b> ${esc(c.dato_curioso)}</div>` : ''}
    ${c.reflexion ? `<div class="meta"><b>🧭 Reflexión del día:</b> ${esc(c.reflexion)}</div>` : ''}
  </div>`;
  return noticias + extras;
}

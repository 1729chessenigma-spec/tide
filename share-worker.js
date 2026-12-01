// Song links for Tide. Wraps the existing worker.js without touching it:
//   /s/<slug>?t=<title>&a=<artist>&d=<seconds>  a small page whose tags make Discord, iMessage, Slack, X and others
//                                               show a song card (cover, title, artist); people who click it land in Tide
//   /  and /index.html                          the app itself, with share.js + share.css added on the way out
// Everything else goes to worker.js exactly as before. Room and Resolver are re-exported so their data stays put.
import base from './worker.js';
export { Room, Resolver } from './worker.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (s, n = 200) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const norm = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const slug = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'song';
const ICONS = '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const clock = (n) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, '0')}`;

/// The song as the music catalogues know it (cover, album, year). Slow or failing lookups just mean a card without a cover.
async function lookup(req, env, ctx, title, artist) {
  try {
    const u = new URL('/api/search', req.url); u.searchParams.set('q', (artist + ' ' + title).trim());
    let timer; const slow = new Promise((_, no) => { timer = setTimeout(() => no(new Error('slow')), 3000); });
    const r = await Promise.race([base.fetch(new Request(u.toString()), env, ctx), slow]); clearTimeout(timer);
    if (!r.ok) return null;
    const list = await r.json(), nt = norm(title), na = norm(artist);
    const same = (x) => norm(x.title) === nt;
    return list.find((x) => same(x) && na && (norm(x.artist).includes(na) || na.includes(norm(x.artist)))) || list.find(same) || null;
  } catch { return null; }
}

function page({ title, artist, album, year, art, dur, origin, appUrl, shareUrl }) {
  const line = [artist, album, year].filter(Boolean).join(' · ');
  const desc = `${line || 'Song'}${dur ? ' · ' + clock(dur) : ''} — play it on Tide`;
  const head = `<title>${esc(title)}${artist ? ' · ' + esc(artist) : ''} | Tide</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:site_name" content="Tide"><meta property="og:type" content="music.song">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(line || 'Song')}">
<meta property="og:url" content="${esc(shareUrl)}">${art ? `<meta property="og:image" content="${esc(art)}"><meta property="og:image:width" content="600"><meta property="og:image:height" content="600">` : ''}
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(line || 'Song')}">${art ? `<meta name="twitter:image" content="${esc(art)}">` : ''}
<meta name="theme-color" content="#e9e7e1">${ICONS}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}
<style>:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070707;color:#f3f3f0;font:16px/1.4 system-ui,-apple-system,Segoe UI,sans-serif}
.c{width:min(380px,90vw);display:grid;gap:14px;justify-items:center;text-align:center;padding:24px}.c img,.c .ph{width:220px;height:220px;border-radius:16px;object-fit:cover;background:#1b1b1b;box-shadow:0 18px 50px -12px rgba(0,0,0,.7)}
h1{margin:6px 0 0;font-size:22px}p{margin:0;color:#a3a39e}a.b{margin-top:8px;padding:12px 26px;border-radius:999px;background:#e9e7e1;color:#111;text-decoration:none;font-weight:650}</style></head>
<body><div class="c">${art ? `<img src="${esc(art)}" alt="">` : '<div class="ph"></div>'}<div><h1>${esc(title)}</h1><p>${esc(line)}</p></div><a class="b" href="${esc(appUrl)}">Open in Tide</a></div>
<script>location.replace(${JSON.stringify(appUrl).replace(/</g, '\\u003c')})</script></body></html>`;
}

async function songPage(req, env, ctx) {
  const url = new URL(req.url);
  const title = clean(url.searchParams.get('t')), artist = clean(url.searchParams.get('a'));
  const dur = Math.max(0, Math.min(36000, Math.round(+url.searchParams.get('d') || 0)));
  if (!title) return Response.redirect(url.origin + '/', 302);
  const shareUrl = `${url.origin}/s/${slug(artist + ' ' + title)}?` + new URLSearchParams({ t: title, a: artist, ...(dur ? { d: String(dur) } : {}) });
  const key = new Request(`${url.origin}/s-cache?` + new URLSearchParams({ t: title, a: artist, d: String(dur) }));
  const hit = await caches.default.match(key); if (hit) return hit;
  const m = await lookup(req, env, ctx, title, artist);
  const t = m ? m.title : title, a = m ? m.artist : artist;
  const appUrl = `${url.origin}/?` + new URLSearchParams({ song: t, by: a, ...((dur || (m && m.duration)) ? { len: String(dur || m.duration) } : {}) });
  const html = page({ title: t, artist: a, album: m ? m.album : '', year: m ? m.year : '', art: m && /^https:\/\//.test(m.art || '') ? m.art : '', dur: dur || (m ? m.duration : 0), origin: url.origin, appUrl, shareUrl });
  const res = new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': `public, max-age=${m ? 86400 : 300}` } });
  ctx.waitUntil(caches.default.put(key, res.clone()));
  return res;
}

export default {
  async fetch(req, env, ctx) {
    const p = new URL(req.url).pathname;
    if ((req.method === 'GET' || req.method === 'HEAD') && p.startsWith('/s/')) return songPage(req, env, ctx);
    // The Mac app runs from a local file, so its calls to the rooms need permission from the browser engine (CORS). Sockets pass straight through.
    if (p === '/api/room' || p.startsWith('/api/room/')) {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      const r = await base.fetch(req, env, ctx);
      if (r.status === 101 || r.webSocket || r.headers.get('upgrade')) return r;
      const h = new Headers(r.headers); for (const k in CORS) h.set(k, CORS[k]);
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
    }
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      const r = await env.ASSETS.fetch(req);
      if (!(r.headers.get('content-type') || '').includes('text/html')) return r;
      return new HTMLRewriter()
        .on('head', { element(e) { e.append(ICONS + '<link rel="stylesheet" href="/share.css"><link rel="stylesheet" href="/fixes.css">', { html: true }); } })
        .on('body', { element(e) { e.append('<script src="/share.js"></script><script src="/site-fixes.js"></script>', { html: true }); } })
        .transform(r);
    }
    return base.fetch(req, env, ctx);
  },
};

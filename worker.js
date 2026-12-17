// Tide on the web: song search (Apple + Deezer + Wikipedia, ranked by how many people play a song), song links that show
// as cards in Discord and other apps, a small allow-listed fetch proxy, and listen-along rooms (one Durable Object per room).
const FETCH_HOSTS = new Set(['lrclib.net', 'itunes.apple.com', 'translate.googleapis.com', 'clients5.google.com', 'api.deezer.com', 'en.wikipedia.org', 'music.163.com']);
const BROWSER_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });

const SYNC_CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store' };

const iso = (d) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const he = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
/// A video's own title and channel, as a song and an artist: "Artist - Title (Official Video)" or a "- Topic" channel.
export function toTrack(item, detail) {
  const sn = item.snippet || {}; let title = he(sn.title), artist = he(sn.channelTitle);
  if (/ - Topic$/i.test(artist)) artist = artist.replace(/ - Topic$/i, '');
  else { const m = /^(.{1,60}?)\s+[-–—]\s+(.+)$/.exec(title); if (m) { artist = m[1]; title = m[2]; } else artist = artist.replace(/VEVO$/i, '').trim(); }
  title = title.replace(/\s*[(\[]\s*(official|lyric|lyrics|audio|video|music video|visuali[sz]er|hd|4k)[^)\]]*[)\]]/gi, '').trim();
  const th = sn.thumbnails || {};
  return { title, artist, album: '', art: (th.high || th.medium || th.default || {}).url || '', duration: iso(detail && detail.contentDetails && detail.contentDetails.duration), videoId: item.id && (item.id.videoId || item.id) };
}
const fold = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const norm = (x) => fold(x).replace(/\s*[(\[].*?[)\]]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = (x) => fold(x).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const lead = (a) => String(a || '').split(/\s*(?:,|&|\sfeat\.?\s|\sft\.?\s|\sx\s|\swith\s)\s*/i)[0].trim();
const tidy = (t) => String(t || '').replace(/\s*[(\[][^)\]]*[)\]]/g, '').replace(/\s+-\s+.*$/, '').replace(/"/g, '').trim();
const VERSION = /\b(slowed|reverb|sped[\s-]?up|nightcore|8d|karaoke|instrumental|cover|remix|live|acoustic|bass[\s-]?boost(ed)?|1[\s-]?hour|loop|tiktok|mashup)\b/i;
const SOFT = /\b(live|remix|acoustic|demo|session|version|edit|sped|cover|stripped|unplugged|karaoke|slowed|reverb|nightcore|lofi|lo-fi|instrumental|piano|tribute)\b/i;
const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((ok) => setTimeout(() => ok(null), ms))]);
const getJson = async (url, ms = 3500, headers = {}) => {
  const r = await within(fetch(url, { headers: { 'user-agent': BROWSER_UA, accept: 'application/json', ...headers } }), ms);
  if (!r || !r.ok) return null;
  try { return await r.json(); } catch { return null; }
};

const appleSearch = async (q, n = 25) => {
  const j = await getJson('https://itunes.apple.com/search?' + new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: String(n) }));
  return j && j.results ? j.results.filter((x) => x.trackName && x.artistName).map((x) => ({ title: x.trackName, artist: x.artistName, album: x.collectionName || '', art: (x.artworkUrl100 || '').replace('100x100bb', '600x600bb'), duration: Math.round((x.trackTimeMillis || 0) / 1000), videoId: '', year: String(x.releaseDate || '').slice(0, 4) })) : null;
};
const deezerTrack = (x) => ({ title: x.title_short || x.title, artist: (x.artist || {}).name || '', album: (x.album || {}).title || '', art: (x.album || {}).cover_xl || (x.album || {}).cover_big || '', duration: x.duration || 0, videoId: '', year: '', rank: x.rank || 0 });
const deezerSearch = async (q, n = 25) => {
  const j = await getJson('https://api.deezer.com/search?' + new URLSearchParams({ q, limit: String(n) }));
  return j && !j.error && j.data ? j.data.filter((x) => x.title && x.artist).map(deezerTrack) : null;
};
/// How many people play one exact song, from Deezer ("rank": about 1,000 for a deep cut, a million or more for a hit).
const deezerRank = async (t) => {
  const j = await getJson('https://api.deezer.com/search?' + new URLSearchParams({ q: `artist:"${tidy(lead(t.artist))}" track:"${tidy(t.title)}"`, limit: '4' }), 2800);
  if (!j || !j.data || !j.data.length) return 0;
  const w = norm(tidy(t.title)), m = j.data.find((d) => norm(tidy(d.title)) === w) || j.data[0];
  return m && norm((m.artist || {}).name).includes(norm(lead(t.artist)).slice(0, 5)) ? m.rank || 0 : 0;
};
/// Wikipedia has a page for most famous songs and says what they are the theme of: "sasageyo" -> "Shinzo wo Sasageyo!".
const wikiAlias = async (q) => {
  const qw = norm(q).split(' ').filter((w) => w.length > 2); if (!qw.length) return [];
  const one = async (term) => {
    const j = await getJson('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', list: 'search', format: 'json', srlimit: '8', srprop: 'snippet', srsearch: term }), 3200);
    return ((j && j.query && j.query.search) || []).map((x) => ({ x, sn: String(x.snippet || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&') }));
  };
  const [a, b] = await Promise.all([one(q + ' opening theme song'), one(q + ' song')]);
  const isSong = ({ x, sn }) => /\((?:[^)]*\s)?(?:song|single)\)$/i.test(x.title) || /\bis (?:a|the) (?:\d{4} )?(?:song|single)\b/i.test(sn);
  const seen = new Set(), out = [];
  for (const it of [...a.filter((i) => isSong(i) && /opening|theme|soundtrack|ending/i.test(i.sn) && qw.some((w) => norm(i.sn).includes(w))), ...b.filter((i) => isSong(i) && qw.some((w) => norm(i.x.title).includes(w)))]) {
    if (seen.has(it.x.title)) continue; seen.add(it.x.title);
    const m = it.sn.match(/\bby ([^.,;"]+?)(?: for | from | as | that | which |\.|,|$)/i);
    out.push({ title: it.x.title.replace(/\s*\([^)]*\)$/, '').replace(/^"|"$/g, ''), artist: m ? m[1].trim() : '' });
  }
  return out.slice(0, 2);
};
const popS = (rank) => rank > 0 ? Math.max(0, Math.min(1, (Math.log10(rank) - 3) / 3)) : 0;   // 1k plays -> 0, 1M -> 1

/// Finding songs costs nothing: Apple's catalogue and Deezer's, asked together, then ranked by how many people play each
/// song, so the real one comes first and covers and remixes follow. Cached for an hour. YouTube is asked only when a
/// song is actually played, once per song for everyone (the answer is remembered for good in the Resolver).
export function rankSongs(q, { apple, dz, alias, ranks }) {
  const qn = norm(q), qw = words(q).split(' ').filter((w) => w.length > 1);
  const cand = new Map();
  const put = (t, src, pos, n, extra = {}) => {
    const k = norm(t.title) + '|' + norm(lead(t.artist)); if (!norm(t.title)) return;
    const e = cand.get(k) || { t, ap: -1, dz: -1, alias: 0, rank: 0 };
    if (!e.t.art && t.art) e.t = { ...e.t, art: t.art };
    if (!e.t.album && t.album) e.t = { ...e.t, album: t.album };
    if (!e.t.year && t.year) e.t = { ...e.t, year: t.year };
    if (!e.t.duration && t.duration) e.t = { ...e.t, duration: t.duration };
    const sc = 1 - pos / Math.max(1, n);
    if (src === 'ap') e.ap = Math.max(e.ap, sc); else if (src === 'dz') e.dz = Math.max(e.dz, sc); else e.alias = Math.max(e.alias, sc);
    if (t.rank) e.rank = Math.max(e.rank, t.rank);
    cand.set(k, e);
  };
  (apple || []).forEach((t, i) => put(t, 'ap', i, apple.length));
  (dz || []).forEach((t, i) => put(t, 'dz', i, dz.length));
  (alias || []).forEach((t, i) => put(t, 'alias', i, alias.length));
  for (const e of cand.values()) { const r = ranks && ranks.get(norm(e.t.title) + '|' + norm(lead(e.t.artist))); if (r && !e.rank) e.rank = r; }
  const soft = SOFT.test(q);
  // a nickname found on Wikipedia only counts when the catalogue has no well-played song with exactly the typed title ("kick back" is KICK BACK, not the album it came from)
  const exactBest = Math.max(0, ...[...cand.values()].filter((e) => !e.alias && norm(e.t.title) === qn).map((e) => e.rank || 0));
  for (const e of cand.values()) if (e.alias && exactBest >= 0.7 * (e.rank || 1) && norm(e.t.title) !== qn) e.alias = 0;
  const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'to', 'in', 'on', 'by', 'feat']), qk = qw.filter((w) => !STOP.has(w));
  const tfOf = (e) => { const th = words(e.t.title); return qk.length ? qk.filter((w) => th.includes(w)).length / qk.length : 0; };
  const maxTF = Math.max(0, ...[...cand.values()].map(tfOf));
  const scored = [...cand.values()].map((e) => {
    const hay = words(e.t.title + ' ' + e.t.artist + ' ' + e.t.album), hit = qw.length ? qw.filter((w) => hay.includes(w)).length / qw.length : 0;
    const tf = tfOf(e);
    const pop = e.rank ? popS(e.rank) : 0.3;
    const rel = Math.max(e.ap, 0) * 0.25 + Math.max(e.dz, 0) * 0.2 + hit * 0.3 + tf * 2.2 + (norm(e.t.title) === qn ? 0.6 : 0);
    const pen = (!soft && SOFT.test(e.t.title + ' ' + e.t.album) ? 0.5 : 0) + (qw.length && hit === 0 && !e.alias ? 3 : 0) + (maxTF > 0 && tf === 0 && !e.alias ? 0.9 : 0);
    return { e, s: 6 * pop + rel + 2.8 * e.alias - pen };
  }).sort((a, b) => b.s - a.s);
  // one version of each song comes first; covers and re-uploads of the same title follow after, so a page is never nearly empty
  const seenTitle = new Set(), out = [], dups = [];
  for (const { e } of scored) {
    const tk = norm(e.t.title);
    const { rank: _r, ...t } = e.t; const item = { ...t, ...(e.rank ? { plays: e.rank } : {}) };
    if (seenTitle.has(tk)) { dups.push(item); continue; }
    seenTitle.add(tk); out.push(item);
  }
  return [...out, ...dups].slice(0, 30);
};
async function search(q, ctx, env) {
  q = String(q || '').trim().slice(0, 120); if (q.length < 2) return [];
  const cache = caches.default, key = new Request('https://tide.cache/s3?q=' + encodeURIComponent(q.toLowerCase()));
  const hit = await cache.match(key); if (hit) return hit.json();
  const [apple, dz, wk] = await Promise.all([appleSearch(q), deezerSearch(q), wikiAlias(q).catch(() => [])]);
  let aliasList = [];
  if (wk.length) {   // a nickname found: look the real title up in both catalogues
    const got = await Promise.all(wk.map(async (w) => { const qq = (w.title + ' ' + w.artist).trim(); const [a, d] = await Promise.all([appleSearch(qq, 6), deezerSearch(qq, 6)]); return [...(d || []), ...(a || [])].find((t) => norm(t.title) === norm(w.title)) || (d || [])[0] || (a || [])[0] || null; }));
    aliasList = got.filter(Boolean);
  }
  if (!apple && !dz && !aliasList.length) {
    let why = 'Apple and Deezer did not answer';
    if (env && env.YT_KEY) { // last resort: YouTube's own search (costs quota, so only when both catalogues fail)
      try {
        const r = await fetch('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({ part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: '15', q, key: env.YT_KEY })), j = await r.json();
        if (r.ok) { const list = (j.items || []).map((i) => toTrack(i)).filter((t) => t.title); if (list.length) return list; }
        else why += ', youtube ' + ((j.error && j.error.message) || r.status);
      } catch (e) { why += ', youtube ' + e.message; }
    }
    throw new Error('Search is busy, try again in a moment (' + why + ')');
  }
  // the songs Apple found that Deezer didn't list get a play count from Deezer, the likeliest ones first
  const ranks = new Map(), have = new Set((dz || []).map((t) => norm(t.title) + '|' + norm(lead(t.artist))));
  const need = [...(apple || []).slice(0, 10), ...aliasList.filter((t) => !t.rank)].filter((t) => !have.has(norm(t.title) + '|' + norm(lead(t.artist)))).slice(0, 8);
  await Promise.all(need.map(async (t) => { const r = await deezerRank(t); if (r) ranks.set(norm(t.title) + '|' + norm(lead(t.artist)), r); }));
  const list = rankSongs(q, { apple, dz, alias: aliasList, ranks });
  if (list.length) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' } })));
  return list;
}

// ---------- song links: /s/<slug>?t=<title>&a=<artist> is a small page whose tags make Discord, iMessage, Slack, X and others show a card ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (s, n = 200) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const slug = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'song';
const clock = (n) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, '0')}`;
const ICONS = '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">';

/// The song as the catalogues know it (cover, album, year). A slow or failing lookup just means a card without a cover.
async function lookup(title, artist, ctx, env) {
  try {
    const list = await within(search((artist + ' ' + title).trim(), ctx, env), 3500); if (!list) return null;
    const nt = norm(title), na = norm(artist), same = (x) => norm(x.title) === nt;
    return list.find((x) => same(x) && na && (norm(x.artist).includes(na) || na.includes(norm(x.artist)))) || list.find(same) || null;
  } catch { return null; }
}
/// The social-card tags for one song (shared by the full app page and the standalone card)
function songHead({ title, artist, album, year, art, dur, shareUrl }) {
  const line = [artist, album, year].filter(Boolean).join(' · ');
  const desc = `${line || 'Song'}${dur ? ' · ' + clock(dur) : ''} — play it on Tide`;
  const ld = { '@context': 'https://schema.org', '@type': 'MusicRecording', name: title, ...(artist ? { byArtist: { '@type': 'MusicGroup', name: artist } } : {}), ...(album ? { inAlbum: { '@type': 'MusicAlbum', name: album } } : {}), ...(dur ? { duration: `PT${Math.floor(dur / 60)}M${dur % 60}S` } : {}), url: shareUrl };
  return `<title>${esc(title)}${artist ? ' · ' + esc(artist) : ''} | Tide</title>
<meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(shareUrl)}">
<meta property="og:site_name" content="Tide"><meta property="og:type" content="music.song">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(line || 'Song')}">
<meta property="og:url" content="${esc(shareUrl)}">${art ? `<meta property="og:image" content="${esc(art)}"><meta property="og:image:width" content="600"><meta property="og:image:height" content="600"><meta property="og:image:alt" content="${esc(title)}">` : ''}
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(line || 'Song')}">${art ? `<meta name="twitter:image" content="${esc(art)}">` : ''}
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}
/// The full Tide app, served at the song's own address with that song's card tags in <head>.
export function songAppHtml(appHtml, info) {
  let h = String(appHtml);
  h = h.replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>/ig, '')
    .replace(/<meta[^>]+(?:name|property)=["'](?:description|og:[a-z:_]+|twitter:[a-z:_]+)["'][^>]*>/ig, '');
  return h.replace(/<head([^>]*)>/i, (m) => `${m}<base href="/">${songHead(info)}`);
}
/// Stand-alone card page (fallback if the app page can't be loaded).
export function songPageHtml({ title, artist, album, year, art, dur, appUrl, shareUrl }) {
  const line = [artist, album, year].filter(Boolean).join(' · ');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${songHead({ title, artist, album, year, art, dur, shareUrl })}<meta name="theme-color" content="#070707">${ICONS}
<style>:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070707;color:#f3f3f0;font:16px/1.4 system-ui,-apple-system,Segoe UI,sans-serif}
.c{width:min(380px,90vw);display:grid;gap:14px;justify-items:center;text-align:center;padding:24px}.c img,.c .ph{width:220px;height:220px;border-radius:16px;object-fit:cover;background:#1b1b1b;box-shadow:0 18px 50px -12px rgba(0,0,0,.7)}
h1{margin:6px 0 0;font-size:22px}p{margin:0;color:#a3a39e}a.b{margin-top:8px;padding:12px 26px;border-radius:999px;background:#e9e7e1;color:#111;text-decoration:none;font-weight:650}</style></head>
<body><div class="c">${art ? `<img src="${esc(art)}" alt="">` : '<div class="ph"></div>'}<div><h1>${esc(title)}</h1><p>${esc(line)}</p></div><a class="b" href="${esc(appUrl)}">Open in Tide</a></div>
<script>location.replace(${JSON.stringify(appUrl).replace(/</g, '\\u003c')})</script></body></html>`;
}
async function songPage(req, env, ctx) {
  const url = new URL(req.url);
  let title = clean(url.searchParams.get('t')), artist = clean(url.searchParams.get('a'));
  const dur = Math.max(0, Math.min(36000, Math.round(+url.searchParams.get('d') || 0)));
  if (!title) {   // a hand-made link: /s/the-weeknd-blinding-lights  or  /s/x?q=blinding lights  -> pick the most played match and go to its own address
    const q = clean(url.searchParams.get('q') || decodeURIComponent(url.pathname.slice(3)).replace(/[-_]+/g, ' '));
    if (!q || q === 'song') return Response.redirect(url.origin + '/', 302);
    const m = (await within(search(q, ctx, env), 3500) || [])[0];
    if (!m) return Response.redirect(url.origin + '/?' + new URLSearchParams({ song: q }), 302);
    return Response.redirect(`${url.origin}/s/${slug(m.artist + ' ' + m.title)}?` + new URLSearchParams({ t: m.title, a: m.artist, ...(m.duration ? { d: String(Math.round(m.duration)) } : {}) }), 302);
  }
  const shareUrl = `${url.origin}/s/${slug(artist + ' ' + title)}?` + new URLSearchParams({ t: title, a: artist, ...(dur ? { d: String(dur) } : {}) });
  const key = new Request(`${url.origin}/s-cache3?` + new URLSearchParams({ t: title, a: artist, d: String(dur) }));
  const hit = await caches.default.match(key); if (hit) return hit;
  const m = await lookup(title, artist, ctx, env);
  const info = { title: m ? m.title : title, artist: m ? m.artist : artist, album: m ? m.album : '', year: m ? m.year : '', art: m && /^https:\/\//.test(m.art || '') ? m.art : '', dur: dur || (m ? m.duration : 0), shareUrl };
  let html = '';
  try { const r = await env.ASSETS.fetch(new Request(url.origin + '/')); if (r.ok) html = songAppHtml(await r.text(), info); } catch {}
  if (!html) html = songPageHtml({ ...info, appUrl: `${url.origin}/?` + new URLSearchParams({ song: info.title, by: info.artist, ...(info.dur ? { len: String(info.dur) } : {}) }) });
  const res = new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': `public, max-age=${m ? 3600 : 300}` } });
  ctx.waitUntil(caches.default.put(key, res.clone()));
  return res;
}

/// The YouTube video for one song: the best embeddable match by title and length.
async function findVideo(env, title, artist, dur) {
  if (!env.YT_KEY) throw new Error('No YT_KEY secret set');
  const s = await (await fetch('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({ part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', maxResults: '8', q: artist + ' ' + title, key: env.YT_KEY }))).json();
  if (s.error) throw new Error(s.error.message || 'YouTube search failed');
  const ids = (s.items || []).map((i) => i.id.videoId).filter(Boolean); if (!ids.length) return '';
  const d = await (await fetch('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({ part: 'contentDetails,status', id: ids.join(','), key: env.YT_KEY }))).json();
  const by = new Map((d.items || []).map((v) => [v.id, v])), want = norm(title), who = norm(artist);
  let best = '', top = -1e9;
  (s.items || []).forEach((i, n) => {
    const v = by.get(i.id.videoId); if (!v || (v.status && v.status.embeddable === false)) return;
    const t = toTrack(i, v), len = t.duration; let sc = -n * 2;
    if (norm(t.title) === want) sc += 40; else if (norm(t.title).includes(want) || want.includes(norm(t.title))) sc += 15; else sc -= 30;
    if (norm(t.artist).includes(who) || who.includes(norm(t.artist))) sc += 25;
    if (dur && len) sc += Math.abs(len - dur) <= 4 ? 30 : Math.abs(len - dur) <= 15 ? 5 : -35;
    if (/ - Topic$/i.test(i.snippet.channelTitle)) sc += 12;
    if (!VERSION.test(title) && VERSION.test(i.snippet.title)) sc -= 45;
    if (sc > top) { top = sc; best = i.id.videoId; }
  });
  return top > -20 ? best : '';
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname;
    if ((req.method === 'GET' || req.method === 'HEAD') && p.startsWith('/s/')) return songPage(req, env, ctx);
    const sm = /^\/api\/sync\/([a-z0-9]{20,64})(\/now)?$/.exec(p);
    if (sm) {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: SYNC_CORS });
      try {
        const body = req.method === 'POST' ? await req.text() : undefined;
        if (body && body.length > 9_000_000) return new Response('{"error":"too big"}', { status: 413, headers: { ...SYNC_CORS, 'content-type': 'application/json' } });
        const r = await env.SYNC.get(env.SYNC.idFromName(sm[1])).fetch('https://sync' + (sm[2] ? '/now' : '/doc'), { method: req.method, body });
        return new Response(await r.text(), { status: r.status, headers: { ...SYNC_CORS, 'content-type': 'application/json' } });
      } catch (e) { return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: { ...SYNC_CORS, 'content-type': 'application/json' } }); }
    }
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      if (p === '/api/search') return json(await search(url.searchParams.get('q'), ctx, env), 200, { 'cache-control': 'public, max-age=300' });
      if (p === '/api/resolve') {
        const title = (url.searchParams.get('title') || '').slice(0, 200), artist = (url.searchParams.get('artist') || '').slice(0, 200), dur = +url.searchParams.get('dur') || 0;
        if (!title) return json({ videoId: '' });
        const key = norm(title) + '|' + norm(artist), store = env.RESOLVER.get(env.RESOLVER.idFromName('global'));
        const got = await (await store.fetch('https://r/get?k=' + encodeURIComponent(key))).json();
        if (got.v) return json({ videoId: got.v });
        const id = await findVideo(env, title, artist, dur);
        if (id) await store.fetch('https://r/put?k=' + encodeURIComponent(key) + '&v=' + id);
        return json({ videoId: id });
      }
      if (p === '/api/radio') { const a = url.searchParams.get('artist') || '', t = url.searchParams.get('title') || ''; const l = await search(a + ' ' + t, ctx, env); const l2 = await search(a, ctx, env); const seen = new Set(); return json([...l, ...l2].filter((x) => { const k = norm(x.title) + '|' + norm(x.artist); if (seen.has(k) || norm(x.title) === norm(t)) return false; seen.add(k); return true; }).slice(0, 40).map((x) => ({ id: 'it:' + norm(x.title) + '|' + norm(x.artist), title: x.title, artist: x.artist, art: x.art, duration: x.duration }))); }
      if (p === '/api/fetch') {
        const u = new URL(url.searchParams.get('url') || 'x:'); if (!FETCH_HOSTS.has(u.hostname) || u.protocol !== 'https:') return json({ status: 403, body: '' });
        const headers = { 'user-agent': u.hostname === 'music.163.com' ? BROWSER_UA : 'Tide-web' };
        if (u.hostname === 'music.163.com') { headers.referer = 'https://music.163.com/'; headers.cookie = 'appver=2.0.2; os=pc'; }
        const r = await fetch(u.toString(), { headers, cf: { cacheTtl: 3600, cacheEverything: true } });
        return json({ status: r.status, body: (await r.text()).slice(0, 2_000_000) });
      }
      if (p === '/api/room' && req.method === 'POST') {
        const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
        const hostKey = crypto.randomUUID(); const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        await stub.fetch('https://room/init', { method: 'POST', body: JSON.stringify({ hostKey }) });
        return json({ code, hostKey });
      }
      const m = /^\/api\/room\/([a-z0-9]{4,12})\/ws$/.exec(p);
      if (m) { if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'websocket only' }, 426); return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req); }
    } catch (e) { return json({ error: String(e.message || e) }, 502); }
    return json({ error: 'not found' }, 404);
  },
};

/// One listen-along room. The host's player is the truth; everyone else follows it.
export class Room {
  constructor(state, env) { this.state = state; this.env = env; }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/init') { const { hostKey } = await req.json(); await this.state.storage.put({ hostKey, made: Date.now() }); return new Response('ok'); }
    if (!(await this.state.storage.get('hostKey'))) return new Response('no such room', { status: 404 });
    const pair = new WebSocketPair(); this.state.acceptWebSocket(pair[1]); pair[1].serializeAttachment({ name: '', host: false });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  everyone() { return this.state.getWebSockets(); }
  presence(skip) { const who = this.everyone().filter((w) => w !== skip).map((w) => w.deserializeAttachment() || {}).filter((a) => a.name !== undefined && a.joined); return { type: 'presence', n: who.length, names: who.map((a) => a.name).slice(0, 12), hostHere: who.some((a) => a.host) }; }
  send(ws, o) { try { ws.send(JSON.stringify(o)); } catch (_) { /* gone */ } }
  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const a = ws.deserializeAttachment() || {};
    if (m.type === 'ping') return this.send(ws, { type: 'pong', t0: m.t0, s: Date.now() });
    if (m.type === 'hello') {
      const hostKey = await this.state.storage.get('hostKey');
      const host = !!m.hostKey && m.hostKey === hostKey;
      ws.serializeAttachment({ name: String(m.name || 'Guest').slice(0, 24), host, joined: true });
      const now = await this.state.storage.get('now');
      this.send(ws, { type: 'welcome', host, state: now || null, s: Date.now() });
      return this.everyone().forEach((w) => this.send(w, this.presence()));
    }
    if (m.type === 'state' && a.host) {
      const t = m.track || {};
      const now = { track: { title: String(t.title || '').slice(0, 200), artist: String(t.artist || '').slice(0, 200), art: String(t.art || '').slice(0, 400), duration: +t.duration || 0, videoId: String(t.videoId || '').slice(0, 20) }, playing: !!m.playing, position: Math.max(0, +m.position || 0), at: Date.now() };
      await this.state.storage.put('now', now);
      return this.everyone().forEach((w) => w !== ws && this.send(w, { type: 'state', state: now, s: Date.now() }));
    }
    if (m.type === 'react' && /^[\p{Emoji}]{1,2}$/u.test(String(m.e || ''))) return this.everyone().forEach((w) => this.send(w, { type: 'react', e: m.e, from: a.name || '' }));
  }
  async webSocketClose(ws) { try { ws.close(); } catch (_) {} this.everyone().forEach((w) => w !== ws && this.send(w, this.presence(ws))); }
  async webSocketError(ws) { return this.webSocketClose(ws); }
}

/// Remembers which video is which song, for everyone, so YouTube is asked about each song only once.
export class Resolver {
  constructor(state) { this.state = state; }
  async fetch(req) {
    const u = new URL(req.url), k = u.searchParams.get('k') || '';
    if (u.pathname === '/get') return new Response(JSON.stringify({ v: (await this.state.storage.get('v:' + k)) || '' }));
    if (u.pathname === '/put') { await this.state.storage.put('v:' + k, u.searchParams.get('v') || ''); return new Response('ok'); }
    return new Response('?', { status: 404 });
  }
}

/// Your library, kept for you. One of these per sync code: the whole library (cut into pieces, because storage values are small)
/// plus "what's playing right now", so another device can pick it up. The code is the only key: keep it long and private.
export class Sync {
  constructor(state) { this.state = state; }
  reply(o, status = 200) { return new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } }); }
  async fetch(req) {
    const u = new URL(req.url), s = this.state.storage;
    if (u.pathname === '/now') {
      if (req.method === 'POST') {
        const raw = await req.text(); if (raw.length > 200_000) return this.reply({ error: 'too big' }, 413);
        let m; try { m = JSON.parse(raw); } catch { return this.reply({ error: 'bad json' }, 400); }
        m.at = Date.now(); await s.put('now', m);
      }
      return this.reply({ now: (await s.get('now')) || null, s: Date.now() });
    }
    const rev = (await s.get('rev')) || 0;
    if (req.method === 'POST') {
      let m; try { m = JSON.parse(await req.text()); } catch { return this.reply({ error: 'bad json' }, 400); }
      if ((m.ifRev || 0) !== rev) return this.reply({ conflict: true, rev }, 409);
      const doc = String(m.doc || ''), size = 100_000, n = Math.ceil(doc.length / size), old = (await s.get('n')) || 0, put = { rev: rev + 1, n, saved: Date.now() };
      for (let i = 0; i < n; i++) put['d' + i] = doc.slice(i * size, (i + 1) * size);
      await s.put(put);
      const gone = []; for (let i = n; i < old; i++) gone.push('d' + i); if (gone.length) await s.delete(gone);
      return this.reply({ rev: rev + 1, s: Date.now() });
    }
    const n = (await s.get('n')) || 0; let doc = '';
    if (n) { const parts = await s.get(Array.from({ length: n }, (_, i) => 'd' + i)); for (let i = 0; i < n; i++) doc += parts.get('d' + i) || ''; }
    return this.reply({ rev, doc, saved: (await s.get('saved')) || 0, s: Date.now() });
  }
}

// Tide on the web: song search (YouTube Data API, key kept as a secret), a small allow-listed fetch proxy, and
// listen-along rooms (one Durable Object per room, WebSockets kept in sync).
const FETCH_HOSTS = new Set(['lrclib.net', 'itunes.apple.com', 'translate.googleapis.com']);
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });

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
const norm = (x) => String(x || '').toLowerCase().replace(/\s*[(\[].*?[)\]]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const VERSION = /\b(slowed|reverb|sped[\s-]?up|nightcore|8d|karaoke|instrumental|cover|remix|live|acoustic|bass[\s-]?boost(ed)?|1[\s-]?hour|loop|tiktok|mashup)\b/i;
/// Finding songs costs nothing: Apple's public catalogue search, no key, cached for a day. YouTube is asked only when a
/// song is actually played, once per song for everyone (the answer is remembered for good in the Resolver).
async function search(q, ctx, env) {
  q = String(q || '').trim().slice(0, 120); if (q.length < 2) return [];
  const cache = caches.default, key = new Request('https://tide.cache/s?q=' + encodeURIComponent(q.toLowerCase()));
  const hit = await cache.match(key); if (hit) return hit.json();
  const seen = new Set(); let list = null, why = '';
  const UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15', accept: 'application/json' };
  try {
    const r = await fetch('https://itunes.apple.com/search?' + new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: '30' }), { headers: UA });
    if (r.ok) list = ((await r.json()).results || []).filter((x) => x.trackName && x.artistName).map((x) => ({ title: x.trackName, artist: x.artistName, album: x.collectionName || '', art: (x.artworkUrl100 || '').replace('100x100bb', '600x600bb'), duration: Math.round((x.trackTimeMillis || 0) / 1000), videoId: '', year: String(x.releaseDate || '').slice(0, 4) }));
    else why = 'itunes ' + r.status;
  } catch (e) { why = 'itunes ' + e.message; }
  if (!list) { // Apple sometimes refuses shared cloud addresses: Deezer's public search is the fallback
    try {
      const r = await fetch('https://api.deezer.com/search?' + new URLSearchParams({ q, limit: '30' }), { headers: UA });
      if (r.ok) { const j = await r.json(); if (j.error) why += ' deezer ' + (j.error.message || j.error.type); else list = (j.data || []).filter((x) => x.title && x.artist).map((x) => ({ title: x.title_short || x.title, artist: x.artist.name, album: (x.album || {}).title || '', art: (x.album || {}).cover_xl || (x.album || {}).cover_big || '', duration: x.duration || 0, videoId: '', year: '' })); }
      else why += ' deezer ' + r.status;
    } catch (e) { why += ' deezer ' + e.message; }
  }
  if (!list && env && env.YT_KEY) { // last resort: YouTube's own search (costs quota, so only when both catalogues fail)
    try {
      const r = await fetch('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({ part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: '15', q, key: env.YT_KEY })), j = await r.json();
      if (r.ok) list = (j.items || []).map((i) => toTrack(i)).filter((t) => t.title);
      else why += ' youtube ' + ((j.error && j.error.message) || r.status);
    } catch (e) { why += ' youtube ' + e.message; }
  }
  if (!list) throw new Error('Search is busy, try again in a moment (' + why.trim() + ')');
  list = list.filter((t) => { const k = norm(t.title) + '|' + norm(t.artist); if (seen.has(k)) return false; seen.add(k); return true; });
  ctx.waitUntil(cache.put(key, new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' } })));
  return list;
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
        const r = await fetch(u.toString(), { headers: { 'user-agent': 'Tide-web' }, cf: { cacheTtl: 3600, cacheEverything: true } });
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

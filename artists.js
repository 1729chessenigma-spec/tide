// Tide artists: search also finds artists, and an artist's page lists every song they have, most popular first, not just
// the ones you've already played. The list comes from Apple's public music catalog (no sign-in); songs play the way any
// song you haven't heard yet does: Tide finds the matching track on YouTube Music when you press play.
(() => {
  const BASE = 'https://itunes.apple.com';
  const CAT = new Map();          // artist (lower case) -> { state: 'loading' | 'ready' | 'none', tracks, art, id, name }
  const HITS = new Map();         // search words (lower case) -> [{ name, id, art }]
  const key = (s) => low(String(s || ''));
  const getJSON = async (path) => { const r = await Native.call('fetch', { url: BASE + path }); if (!r || r.status !== 200) throw new Error('http ' + (r && r.status)); return JSON.parse(r.body); };
  const big = (u) => String(u || '').replace(/\/\d+x\d+(bb)?\./, '/600x600bb.');
  const skip = /\b(karaoke|instrumental|tribute|made famous|originally performed|8-bit|lullaby|piano version of|cover version)\b/i;

  // ---- one artist's songs ----
  async function artistId(name) {
    const d = await getJSON(`/search?term=${encodeURIComponent(name)}&entity=musicArtist&limit=6`);
    const list = (d.results || []).filter((r) => r.artistId && r.artistName);
    return list.find((r) => key(r.artistName) === key(name)) || list[0] || null;
  }
  async function loadCatalog(name) {
    const k = key(name); if (CAT.has(k)) return;
    CAT.set(k, { state: 'loading', tracks: [], name });
    try {
      const a = await artistId(name);
      if (!a) { CAT.set(k, { state: 'none', tracks: [], name }); return redraw(name); }
      const d = await getJSON(`/lookup?id=${a.artistId}&entity=song&limit=200`);
      const seen = new Set(), tracks = [];
      for (const r of d.results || []) {
        if (r.wrapperType !== 'track' || !r.trackName || skip.test(r.trackName + ' ' + (r.collectionName || ''))) continue;
        const sig = normT(r.trackName); if (seen.has(sig)) continue; seen.add(sig);      // the same song on several albums counts once
        tracks.push({ title: r.trackName, artist: r.artistName || a.artistName, album: r.collectionName || '', art: big(r.artworkUrl100), duration: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : 0, itunes: r.trackId });
      }
      CAT.set(k, { state: tracks.length ? 'ready' : 'none', tracks, id: a.artistId, name: a.artistName, art: (tracks.find((t) => t.art) || {}).art || '' });
    } catch (e) { CAT.delete(k); try { dbg('artist catalog failed', { name, e: String(e.message || e) }); } catch (_) {} return; }
    redraw(name);
  }
  const redraw = (name) => { if (View.page === 'collection' && View.id && key(View.id) === 'artist:' + key(name)) render.page(); };

  // The artist page: the full catalog by popularity first; anything of theirs you have that the catalog lacks goes after.
  const _c0 = collection0;
  collection0 = function (id) {
    const c = _c0(id);
    if (!c || typeof id !== 'string' || !id.startsWith('artist:')) return c;
    const name = id.slice(7), k = key(name); loadCatalog(name);
    const cat = CAT.get(k);
    if (!cat) return c;
    if (cat.state === 'loading') { c.sub = [c.sub, 'Loading every song…'].filter(Boolean).join(' · '); return c; }
    if (cat.state !== 'ready') return c;
    const known = c.tracks, byTitle = new Map(known.map((t) => [normT(t.title), t])), used = new Set();
    const ordered = cat.tracks.map((t) => { const have = byTitle.get(normT(t.title)); if (have) { used.add(have); return have.art ? have : { ...have, art: t.art }; } return t; });
    const extra = known.filter((t) => !used.has(t));
    c.tracks = [...ordered, ...extra]; c.byPopularity = true;
    if (!c.art && cat.art) c.art = cat.art;
    c.sub = [`${c.tracks.length} songs, most popular first`, ...(String(c.sub || '').split(' · ').filter((x) => x && !/songs in your library|Loading/.test(x)))].join(' · ');
    return c;
  };

  // ---- artists in search ----
  let hitTimer = 0, lastQ = '';
  async function loadHits(q) {
    const k = key(q).trim(); if (k.length < 2 || spotifyLink(q)) return;
    if (HITS.has(k)) { View.artistHits = { q: k, list: HITS.get(k) }; return; }
    try {
      const d = await getJSON(`/search?term=${encodeURIComponent(q)}&entity=musicArtist&limit=5`);
      const list = (d.results || []).filter((r) => r.artistId && r.artistName).map((r) => ({ name: r.artistName, id: r.artistId, art: '' }));
      if (key(View.query).trim() !== k) return;
      HITS.set(k, list); View.artistHits = { q: k, list }; repaint();
      // A picture for each: the cover of the artist's most popular song.
      await Promise.all(list.slice(0, 4).map(async (h) => { try { const x = await getJSON(`/lookup?id=${h.id}&entity=song&limit=3`); const t = (x.results || []).find((r) => r.wrapperType === 'track'); if (t) h.art = big(t.artworkUrl100); } catch (_) {} }));
      if (key(View.query).trim() === k) repaint();
    } catch (_) {}
  }
  function repaint() {
    if (View.page !== 'search') return;
    const box = $('#q'), had = box && document.activeElement === box, pos = box ? box.selectionStart : 0;
    render.page(); const b2 = $('#q'); if (b2 && had) { b2.focus(); try { b2.setSelectionRange(pos, pos); } catch (_) {} }
  }
  const _rs = runSearch;
  runSearch = function (q, ...rest) {
    const r = _rs(q, ...rest);
    clearTimeout(hitTimer); lastQ = String(q || '');
    if (!String(q || '').trim()) View.artistHits = null; else hitTimer = setTimeout(() => loadHits(lastQ), 120);
    return r;
  };
  const _search = PAGES.search;
  PAGES.search = function (...a) {
    const html = _search.apply(this, a);
    try {
      const h = View.artistHits;
      if (!h || key(View.query).trim() !== h.q || !h.list.length || spotifyLink(View.query)) return html;
      const row = shelf('Artists', h.list.map((x) => card('artist:' + x.name, x.art, x.name, 'Artist', { round: true })).join(''));
      return html.replace('</label>', '</label>' + row);
    } catch (_) { return html; }
  };
})();

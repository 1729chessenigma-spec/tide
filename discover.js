// Tide discovery: a better search and a "Recommended for you" shelf, both built on Deezer's free public catalogue.
//  - Search merges YouTube Music's results with Deezer's, ranks by how well a song matches, how many people play it and
//    whether it is already in your library, and adds Artists and Albums rows. Searching an artist's name gives their hits.
//  - Home gets "Recommended for you" and "Because you listen to …", from the artists you play, like and follow.
// Loads after searchclean.js. If Deezer can't be reached everything falls back to what Tide did before.
(() => {
  const base = Native.call;
  const WEB = document.documentElement.dataset.platform === 'web';   // on the website the server already ranks the search; only the Home shelves are added
  const TTL = 30 * 60 * 1000, WAIT = 3200;
  const enc = encodeURIComponent;
  const SOFT = /\b(live|remix|acoustic|demo|session|version|edit|sped|cover|stripped|unplugged|karaoke)\b/i;
  const pop = (rank) => Math.max(0, Math.min(1, Math.log10(1 + (rank || 0)) / 6));
  const norm = (s) => low(String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

  // ---------- Deezer ----------
  const cache = new Map();
  const DZ = {
    async get(path) {
      const hit = cache.get(path);
      if (hit && Date.now() - hit.at < TTL) return hit.v;
      const req = base.call(Native, 'fetch', { url: 'https://api.deezer.com' + path })
        .then((r) => { if (!r || r.status !== 200) return null; try { const j = JSON.parse(r.body); return j && !j.error ? j : null; } catch { return null; } })
        .catch(() => null);
      const v = await Promise.race([req, new Promise((ok) => setTimeout(() => ok(null), WAIT))]);
      if (v) { cache.set(path, { v, at: Date.now() }); if (cache.size > 300) cache.delete(cache.keys().next().value); }
      return v;
    },
  };
  const toTrack = (d, album) => d && d.title && d.artist ? {
    title: d.title, artist: d.artist.name || '', album: (d.album && d.album.title) || (album && album.title) || '',
    art: (d.album && (d.album.cover_xl || d.album.cover_big)) || (album && album.art) || '', duration: d.duration || 0, _rank: d.rank || 0,
  } : null;
  const clean = (list, q) => { try { return window.__tideSearchClean ? window.__tideSearchClean(list, q) : list; } catch { return list; } };

  // ---------- search ----------
  const SX = new Map();        // query -> { artists, albums }
  const PREC = new Map();      // song key -> Deezer rank
  const popS = (rank) => rank > 0 ? Math.max(0, Math.min(1, (Math.log10(rank) - 3) / 3)) : 0;   // 1k plays -> 0, 1M -> 1
  const tidy = (t) => String(t || '').replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '').replace(/\s+-\s+.*$/, '').replace(/["]/g, '').trim();
  const within = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(() => ok(null), ms))]);
  async function rankOf(t) {
    const k = keyOf(t); if (PREC.has(k)) return PREC.get(k);
    const j = await DZ.get(`/search?limit=4&q=${enc(`artist:"${tidy(lead(t.artist))}" track:"${tidy(t.title)}"`)}`);
    let r = 0;
    if (j && j.data) { const w = norm(tidy(t.title)); const m = j.data.find((d) => norm(tidy(d.title)) === w) || j.data[0]; if (m && norm(m.artist && m.artist.name).includes(norm(lead(t.artist)).slice(0, 6))) r = m.rank || 0; }
    PREC.set(k, r); return r;
  }
  // ---------- other search engines ----------
  // Spotify's and Apple's catalogues both rank by what people actually play, so their top hit is usually "the" song.
  // We ask them, then find that exact song on YouTube Music so it plays.
  const itun = async (q) => {
    try { const r = await within(base.call(Native, 'fetch', { url: 'https://itunes.apple.com/search?media=music&entity=song&limit=8&term=' + enc(q) }), 3500);
      const j = r && r.status === 200 ? JSON.parse(r.body) : null;
      return ((j && j.results) || []).filter((x) => x.trackName).map((x) => ({ title: x.trackName, artist: x.artistName || '', album: x.collectionName || '', sp: 0 })); } catch { return []; }
  };
  const spot = async (q) => {
    try { if (!Spotify.canSearch()) return [];
      const r = await within(Spotify.get(`/search?q=${enc(q)}&type=track&limit=8`), 3500);
      return ((r && r.tracks && r.tracks.items) || []).filter((t) => t && t.name).map((t) => ({ title: t.name, artist: (t.artists || []).map((a) => a.name).join(', '), album: (t.album && t.album.name) || '', sp: (t.popularity || 0) / 100, spotifyId: t.id })); } catch { return []; }
  };
  const wiki = async (q) => {   // Wikipedia has a page for most famous songs, and says what they are the theme of
    const qw = norm(q).split(' ').filter((w) => w.length > 2);
    const one = async (term) => {
      try {
        const r = await within(base.call(Native, 'fetch', { url: 'https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=8&srprop=snippet&srsearch=' + enc(term) }), 3500);
        const j = r && r.status === 200 ? JSON.parse(r.body) : null;
        return ((j && j.query && j.query.search) || []).map((x) => ({ x, sn: String(x.snippet || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&') }));
      } catch { return []; }
    };
    const [a, b] = await Promise.all([one(q + ' opening theme song'), one(q + ' song')]);
    const isSong = ({ x, sn }) => /\((?:[^)]*\s)?(?:song|single)\)$/i.test(x.title) || /\bis (?:a|the) (?:\d{4} )?(?:song|single)\b/i.test(sn);
    const seen = new Set(), out = [];
    for (const it of [...a.filter((i) => isSong(i) && /opening|theme|soundtrack|ending/i.test(i.sn) && qw.some((w) => norm(i.sn).includes(w))),
                      ...b.filter((i) => isSong(i) && qw.some((w) => norm(i.x.title).includes(w)))]) {
      if (seen.has(it.x.title)) continue; seen.add(it.x.title);
      const m = it.sn.match(/\bby ([^.,;"]+?)(?: for | from | as | that | which |\.|,|$)/i);
      out.push({ title: it.x.title.replace(/\s*\([^)]*\)$/, '').replace(/^"|"$/g, ''), artist: m ? m[1].trim() : '' });
    }
    return out.slice(0, 3);
  };
  const sameSong = (t, h) => {
    const a = norm(tidy(t.title)), b = norm(tidy(h.title)); if (!a || !b) return false;
    const aw = new Set(a.split(' ')), bw = b.split(' '); const ov = bw.filter((w) => aw.has(w)).length / Math.max(bw.length, aw.size);
    const aw2 = norm(h.artist).split(' ').filter((w) => w.length > 3); return ov >= 0.6 && (!aw2.length || aw2.some((w) => norm(t.artist).includes(w.slice(0, 5))));
  };
  async function resolve(h, args) {
    const r = await within(base.call(Native, 'search', { ...(args || {}), q: `${tidy(h.title)} ${lead(h.artist)}` }).catch(() => null), 4500);
    const list = Array.isArray(r) ? r : []; const t = list.find((x) => sameSong(x, h)) || null;
    return t ? { ...t, ...(h.spotifyId ? { spotifyId: h.spotifyId } : {}) } : null;
  }
  const EXPAND = [' opening', ' theme song', ' ost'];
  async function merge(ytm, q, args) {
    const qn = norm(q); if (qn.length < 2) return ytm;
    const words = qn.split(' ').filter((w) => w.length > 1), soft = SOFT.test(q);
    const expQ = qn.split(' ').length <= 4 ? EXPAND.filter((e) => !qn.includes(e.trim())) : [];
    const [engW, dzE1, dzE2, engS, engI, engS2, engI2, found, artists, albums, ...exps] = await Promise.all([
      wiki(q), expQ[0] ? DZ.get(`/search?limit=20&q=${enc(q + expQ[0])}`) : null, expQ[1] ? DZ.get(`/search?limit=20&q=${enc(q + expQ[1])}`) : null,
      spot(q), itun(q), expQ.length ? spot(q + expQ[0]) : [], expQ.length ? itun(q + expQ[0]) : [],
      DZ.get(`/search?limit=40&q=${enc(q)}`), DZ.get(`/search/artist?limit=8&q=${enc(q)}`), DZ.get(`/search/album?limit=8&q=${enc(q)}`),
      ...expQ.map((e) => within(base.call(Native, 'search', { ...(args || {}), q: q + e }).catch(() => null), 7000)),
    ]);
    const dz = ((found && found.data) || []).map((d) => toTrack(d)).filter(Boolean);
    let top = [];
    const a0 = artists && artists.data && artists.data[0];
    if (a0 && norm(a0.name) === qn && (a0.nb_fan || 0) > 20000) {
      const t = await DZ.get(`/artist/${a0.id}/top?limit=20`);
      top = ((t && t.data) || []).map((d) => toTrack(d)).filter(Boolean);
    }
    SX.set(low(q), { artists: ((artists && artists.data) || []).slice(0, 8), albums: ((albums && albums.data) || []).slice(0, 8) });
    const known = new Set(); try { allKnown().forEach((t) => known.add(keyOf(t))); } catch {}
    const cand = new Map();
    const vids = ytm.filter((v) => v && v.plays > 0);
    const put = (t, src, pos, n) => {
      if (!t || !t.title) return;
      const k = keyOf(t);
      const e = cand.get(k) || { t, orig: -1, dz: -1, top: -1, exp: 0, expBest: 0, rank: 0 };
      if (!e.t.art && t.art) e.t = { ...e.t, art: t.art };
      const sc = 1 - pos / Math.max(1, n);
      if (src === 'orig') e.orig = Math.max(e.orig, sc);
      else if (src === 'dz') e.dz = Math.max(e.dz, sc);
      else if (src === 'top') e.top = Math.max(e.top, sc);
      else { e.exp++; e.expBest = Math.max(e.expBest, sc); }
      if (t._rank) e.rank = Math.max(e.rank, t._rank);
      if (t.plays) e.plays = Math.max(e.plays || 0, t.plays);
      cand.set(k, e);
    };
    ytm.forEach((t, i) => put(t, 'orig', i, ytm.length));
    clean(dz, q).forEach((t) => put(t, 'dz', dz.indexOf(t), dz.length || 1));
    top.forEach((t, i) => put(t, 'top', i, top.length));
    [dzE1, dzE2].forEach((r) => { const l = ((r && r.data) || []).map((d) => toTrack(d)).filter(Boolean); clean(l, q).slice(0, 15).forEach((t, i) => put(t, 'exp', i, 15)); });
    exps.forEach((r) => { if (Array.isArray(r)) r.slice(0, 15).forEach((t, i) => put(t, 'exp', i, 15)); });
    // Resolve each engine's best few to a playable version, and reward songs the engines agree on.
    const picks = [[engW, 0, 'w'], [engS, 1.0], [engI, 0.4], [engS2, 0.7], [engI2, 0.25]];
    const jobs = []; picks.forEach(([list, w, tag]) => list.slice(0, tag ? 3 : 4).forEach((h, i) => jobs.push({ h, w, i, tag })));
    const got = await within(Promise.all(jobs.map(async (j) => ({ ...j, t: await resolve(j.h, args) }))), 6000);
    (got || []).forEach((j) => { if (!j.t) return; const k = keyOf(j.t); const e = cand.get(k) || { t: j.t, orig: -1, dz: -1, top: -1, exp: 0, expBest: 0, rank: 0 }; if (j.tag === 'w') { e.wiki = Math.max(e.wiki || 0, 1 - j.i * 0.2); cand.set(k, e); return; } e.eng = (e.eng || 0) + j.w * (1 - j.i * 0.22); e.sp = Math.max(e.sp || 0, j.h.sp || 0); cand.set(k, e); });
    // The most promising ~16 get a real popularity number from Deezer.
    const pre = (e) => (e.eng || 0) * 0.9 + Math.max(e.orig, 0) * 0.6 + Math.max(e.dz, 0) * 0.5 + Math.max(e.top, 0) + e.exp * 0.35 + e.expBest * 0.3;
    const lead16 = [...cand.values()].sort((a, b) => pre(b) - pre(a)).slice(0, 16);
    await within(Promise.all(lead16.map(async (e) => { if (!e.rank) e.rank = await rankOf(e.t); })), 2600);
    // Songs titled in another script: get their English meaning so an English search can match them.
    if (window.__tideTitleTr) await within(Promise.all([...cand.values()].filter((e) => /[^\u0000-\u024F]/.test(e.t.title)).slice(0, 14).map((e) => window.__tideTitleTr(e.t.title))), 2200);
    const scored = [...cand.values()].map((e) => {
      const t = e.t, hay = norm(t.title + ' ' + t.artist + ' ' + (t.album || '') + ' ' + (window.__tideTitleTrCached ? window.__tideTitleTrCached(t.title) : ''));
      const hit = words.length ? words.filter((w) => hay.includes(w)).length / words.length : 0;
      // Plays on YouTube Music: its own number if it gave one, else the official video of the same song.
      let pl = e.plays || 0;
      if (!pl) { const ct = norm(t.title), ca = norm(t.artist); for (const v of vids) { const vt = norm(v.title); if (vt && ct && (vt === ct || (ct.length > 4 && (vt.includes(ct) || ct.includes(vt)))) && (!ca || !v.artist || norm(v.artist).split(' ').some((w) => w.length > 2 && ca.includes(w)))) pl = Math.max(pl, v.plays); } }
      e.pl = pl;
      const ytPop = pl > 0 ? Math.max(0, Math.min(1, (Math.log10(pl) - 5) / 3)) : 0;   // 100k plays -> 0, 100M -> 1
      const pop = Math.max(e.rank ? popS(e.rank) : 0.3, e.sp || 0, ytPop);
      const direct = e.orig >= 0 || e.dz >= 0 || e.top >= 0 || e.eng > 0 || e.wiki > 0;
      const rel = Math.max(e.orig, 0) * 0.2 + Math.max(e.dz, 0) * 0.15 + (e.top >= 0 ? 0.4 : 0) + Math.min(e.exp, 3) * 0.15 + e.expBest * 0.6 + hit * 0.08 + (norm(t.title) === qn ? 0.04 : 0);
      const penalty = (!soft && SOFT.test(t.title) ? 0.4 : 0) + (!direct && e.exp < 2 ? 0.3 : 0) + (words.length && hit === 0 && !e.wiki && !(e.eng > 0.5) ? 3 : 0);   // nothing of what was typed in it, and no engine vouches for it
      return { t, s: 6 * pop + rel + 2.6 * (e.wiki || 0) + 0.9 * Math.min(e.eng || 0, 2.2) + (known.has(keyOf(t)) ? 0.15 : 0) - penalty, order: e.orig >= 0 ? 1 - e.orig : 1 };
    });
    scored.sort((a, b) => b.s - a.s || a.order - b.order); window.__dbg = scored.slice(0, 10).map((x) => { const c = cand.get(keyOf(x.t)); return [x.t.title, x.t.artist, +x.s.toFixed(2), c.rank, +(c.sp || 0).toFixed(2), +(c.eng || 0).toFixed(2), c.exp, c.orig >= 0 ? +c.orig.toFixed(2) : -1, c.wiki ? 'WIKI' : '', c.pl || 0]; }); window.__dbgEng = [engW, engS, engI, engS2, engI2].map((l) => l.slice(0, 4).map((h) => h.title + ' / ' + h.artist)); (window.__dbgAll = window.__dbgAll || {})[low(q)] = { rows: window.__dbg, eng: window.__dbgEng };
    // one version per song: the same title by a lesser-known artist after a famous one is almost always a cover
    const seen = new Map(), out = [];
    for (const x of scored) { const tk = norm(tidy(x.t.title)); const n = seen.get(tk) || 0; if (n >= 1 && out.length < 14) continue; seen.set(tk, n + 1); const { _rank, ...t } = x.t; out.push(t); }
    return out.concat(scored.filter((x) => !out.some((o) => keyOf(o) === keyOf(x.t))).map((x) => { const { _rank, ...t } = x.t; return t; }));
  }
  Native.call = function (name, args) {
    if (name !== 'search') return base.apply(this, arguments);
    let q = args && args.q ? String(args.q).trim() : '';
    if (/\s*\?\?$/.test(q)) { q = q.replace(/\s*\?\?$/, ''); args = { ...args, q }; window.__wantDbg = true; }
    const p = base.call(this, name, args);
    if (!p || !p.then || q.length < 2) return p;
    // Show what YouTube Music says straight away if the better ranking takes more than ~1.6 s, then swap it in.
    return p.then((r0) => {
      const raw = Array.isArray(r0) ? r0 : [];
      const job = merge(raw, q, args).then((out) => { if (window.__wantDbg) showDbg(q); return out; }, (e) => {
        if (window.__wantDbg) { (window.__dbgAll = window.__dbgAll || {})[low(q)] = { rows: [['ERROR', String(e && e.message), 0]], eng: [] }; showDbg(q); }
        return raw;
      });
      let done = false; job.then(() => { done = true; });
      return Promise.race([job, new Promise((ok) => setTimeout(() => ok(null), 12000))]).then((first) => {
        if (first || done) return first || raw;
        job.then((out) => {
          try {
            const C = window.__tideSearchCache; if (C) C.set(low(q), { list: out, at: Date.now() });
            const cur = low(String(View.query || '').replace(/\s*\?\?$/, '').trim());
            if (View.page === 'search' && cur === low(q) && out && out.length) {
              View.results = out;
              const box = $('#q'), had = box && document.activeElement === box, val = box ? box.value : null, s0 = box ? box.selectionStart : 0, s1 = box ? box.selectionEnd : 0;
              render.page(); const n = $('#q'); if (n && val !== null && had) { n.value = val; n.focus(); try { n.setSelectionRange(s0, s1); } catch (_) {} }
            }
          } catch (_) {}
        });
        return raw;
      });
    });
  };
  function showDbg(q) {
    const cur = low(String((View && View.query) || '').replace(/\s*\?\?$/, '').trim());
    if (q && cur && low(q) !== cur) return;             // a search for a half-typed word: ignore
    const hit = (window.__dbgAll || {})[q ? low(q) : cur];
    const old = document.getElementById('searchdbg'); if (old) old.remove(); if (!hit) return;
    const d = document.createElement('div'); d.id = 'searchdbg';
    d.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:99999;background:#000e;color:#fff;font:11px/1.45 ui-monospace,Menlo,monospace;padding:10px 12px;border:1px solid #f05138;border-radius:10px;max-width:760px;white-space:pre-wrap';
    d.textContent = 'RANKING for "' + (q || cur) + '"\ntitle | artist | score | deezerRank | spotifyPop | engines | expHits | orig\n' + (hit.rows || []).map((r) => r.join(' | ')).join('\n') + '\nENG ' + JSON.stringify(hit.eng || []) + '\n(click to close)';
    d.onclick = () => d.remove(); document.body.appendChild(d);
  }
  document.addEventListener('keydown', (e) => { if (e.shiftKey && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); const d = document.getElementById('searchdbg'); if (d) d.remove(); else showDbg(null); } });
  // a debug box is only for the search it belongs to
  setInterval(() => { const d = document.getElementById('searchdbg'); if (d && !/^RANKING for "(.*)"/.test(d.textContent.split('\n')[0] + '')) return; const m = d && d.textContent.match(/^RANKING for "([^"]*)"/); if (m && low(String(View.query || '').replace(/\s*\?\?$/, '').trim()) !== low(m[1])) d.remove(); }, 800);

  if (WEB) Native.call = base;

  // Artists and Albums rows under the songs
  const oSearch = PAGES.search;
  PAGES.search = function () {
    let html = oSearch.apply(this, arguments);
    const sx = View.results && View.query ? SX.get(low(View.query.trim())) : null;
    if (!sx) return html;
    const qn2 = norm(View.query), words2 = qn2.split(' ').filter((w) => w.length > 1);
    const real = sx.artists.filter((a) => a && a.name && (a.nb_fan || 0) > 40000 && (norm(a.name) === qn2 || norm(a.name).startsWith(qn2) || qn2.startsWith(norm(a.name))));
    html = html.replace(/<section class="shelf"><div class="shelf-head"><h2>Artists<\/h2>[\s\S]*?<\/section>/, '');
    const artists = real.slice(0, 5).map((a) => { window.__dzArt = window.__dzArt || {}; window.__dzArt[a.id] = a; return card('dzartist:' + a.id, a.picture_xl || a.picture_big || '', a.name, 'Artist', { round: true }); }).join('');
    const albums = sx.albums.filter((a) => a && a.title && words2.every((w) => norm(a.title + ' ' + ((a.artist && a.artist.name) || '')).includes(w))).slice(0, 6).map((a) => { window.__dzAlb = window.__dzAlb || {}; window.__dzAlb[a.id] = a; return card('dzalbum:' + a.id, a.cover_xl || a.cover_big || '', a.title, (a.artist && a.artist.name) || 'Album'); }).join('');
    const extra = shelf('Artists', artists) + shelf('Albums', albums);
    return extra ? html.replace(/<\/div>\s*$/, extra + '</div>') : html;
  };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-open^="dzartist:"], [data-open^="dzalbum:"]'); if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const [kind, id] = b.dataset.open.split(':');
    if (kind === 'dzartist') {
      const a = (window.__dzArt || {})[id] || {}; toast('Playing ' + (a.name || 'artist'));
      const t = await DZ.get(`/artist/${id}/top?limit=40`);
      const list = ((t && t.data) || []).map((d) => toTrack(d)).filter((x) => x && !isBlocked(x)).map(({ _rank, ...x }) => x);
      if (list.length) playList(list, 0, { id: 'dzartist:' + id, name: (a.name || 'Artist') + ' · top songs' }, { shuffle: false }); else toast('Couldn’t load that artist');
    } else {
      const a = (window.__dzAlb || {})[id] || {}; toast('Playing ' + (a.title || 'album'));
      const t = await DZ.get(`/album/${id}/tracks?limit=100`);
      const meta = { title: a.title || '', art: a.cover_xl || a.cover_big || '' };
      const list = ((t && t.data) || []).map((d) => toTrack({ ...d, artist: d.artist || a.artist }, meta)).filter((x) => x && !isBlocked(x)).map(({ _rank, ...x }) => x);
      if (list.length) playList(list, 0, { id: 'dzalbum:' + id, name: a.title || 'Album' }, { shuffle: false }); else toast('Couldn’t load that album');
    }
  }, true);

  // ---------- Recommended for you ----------
  const Reco = {
    busy: false, tries: 0,
    recs() { return D.recs && D.recs.shelves ? D.recs : null; },
    stale() { const r = this.recs(); return !r || Date.now() - r.at > 10 * 3600 * 1000 || r.sig !== this.sig(); },
    seeds() {
      const w = new Map(), now = Date.now();
      const add = (name, v) => { const n = lead(name || ''); if (!n) return; if (/^(hide|block)$/.test(artistMode(n))) return; const k = low(n); const o = w.get(k) || { name: n, w: 0 }; o.w += v; w.set(k, o); };
      (D.history || []).slice(0, 400).forEach((h) => { if (h && h.t) add(h.t.artist, now - h.at < 14 * 864e5 ? 1.6 : 0.8); });
      (D.liked || []).forEach((t) => add(t.artist, 1.4));
      (D.playlists || []).forEach((p) => (p.tracks || []).slice(0, 40).forEach((t) => add(t.artist, 0.35)));
      ((D.taste && D.taste.artists) || []).slice(0, 25).forEach((a, i) => add(a.name, 4 - i * 0.12));
      return [...w.values()].sort((a, b) => b.w - a.w).slice(0, 10);
    },
    sig() { return this.seeds().slice(0, 4).map((s) => low(s.name)).join('|'); },
    async build() {
      if (this.busy) return; this.busy = true; this.last = Date.now(); let changed = false;
      try {
        const seeds = this.seeds().slice(0, 8); if (!seeds.length) return;
        const knownT = new Set(), knownA = new Set();
        allKnown().forEach((t) => { knownT.add(keyOf(t)); knownA.add(low(lead(t.artist))); });
        const per = await Promise.all(seeds.map(async (s) => {
          const f = await DZ.get(`/search/artist?limit=3&q=${enc(s.name)}`);
          const hit = f && f.data && (f.data.find((a) => norm(a.name) === norm(s.name)) || null); if (!hit) return null;
          const rel = await DZ.get(`/artist/${hit.id}/related?limit=12`);
          return { seed: s, id: hit.id, rel: (rel && rel.data) || [] };
        }));
        const cand = new Map();
        per.filter(Boolean).forEach(({ seed, rel }) => rel.forEach((r, i) => {
          if (!r || !r.name || /^(hide|block)$/.test(artistMode(r.name))) return;
          const k = low(r.name), e = cand.get(k) || { a: r, score: 0, best: seed, bestW: 0 };
          const add = seed.w * (1 - i / 14); e.score += add; if (add > e.bestW) { e.bestW = add; e.best = seed; }
          cand.set(k, e);
        }));
        const arts = [...cand.values()].map((e) => ({ ...e, score: e.score * (0.7 + 0.3 * Math.min(1, Math.log10(1 + (e.a.nb_fan || 0)) / 6.5)) * (knownA.has(low(e.a.name)) ? 0.6 : 1) })).sort((a, b) => b.score - a.score).slice(0, 14);
        const tops = await Promise.all(arts.map((e) => DZ.get(`/artist/${e.a.id}/top?limit=8`)));
        const max = arts.length ? arts[0].score : 1;
        const items = [];
        arts.forEach((e, i) => {
          const list = ((tops[i] && tops[i].data) || []).map((d) => toTrack(d)).filter((t) => t && !knownT.has(keyOf(t)) && !isBlocked(t) && !SOFT.test(t.title));
          list.slice(0, 3).forEach((t, j) => items.push({ t, seed: e.best.name, s: (e.score / max) * 0.65 + pop(t._rank) * 0.35 - j * 0.04 }));
        });
        items.sort((a, b) => b.s - a.s);
        // no artist twice in a row, a few from each
        const per2 = new Map(), picked = [];
        for (const it of items) { const k = low(lead(it.t.artist)); if ((per2.get(k) || 0) >= 2) continue; per2.set(k, (per2.get(k) || 0) + 1); picked.push(it); if (picked.length >= 36) break; }
        const spread = []; const pool = picked.slice();
        while (pool.length) { const i = pool.findIndex((x) => !spread.length || low(lead(x.t.artist)) !== low(lead(spread[spread.length - 1].t.artist))); spread.push(...pool.splice(i < 0 ? 0 : i, 1)); }
        const strip = ({ _rank, ...t }) => t;
        const shelves = [{ title: 'Recommended for you', tracks: spread.slice(0, 28).map((x) => strip(x.t)) }];
        const shown = new Set(shelves[0].tracks.map((t) => keyOf(t))); const bySeed = new Map(); picked.filter((x) => !shown.has(keyOf(x.t))).forEach((x) => { (bySeed.get(x.seed) || bySeed.set(x.seed, []).get(x.seed)).push(strip(x.t)); });
        [...bySeed.entries()].filter(([, l]) => l.length >= 4).sort((a, b) => b[1].length - a[1].length).slice(0, 2).forEach(([seed, l]) => shelves.push({ title: 'Because you listen to ' + seed, tracks: l.slice(0, 14) }));
        if (shelves[0].tracks.length >= 4) { D.recs = { at: Date.now(), sig: this.sig(), shelves }; save(); changed = true; }
      } catch (e) { this.tries++; }
      finally { this.busy = false; if (changed && View.page === 'home') render.page(); }
    },
    kick() { if (!this.busy && this.tries < 3 && Date.now() - (this.last || 0) > 90000) this.build(); },
    html() {
      if (this.stale() && !this.busy) this.kick();
      const r = this.recs(); if (!r) return '';
      return r.shelves.map((s, i) => {
        const tracks = s.tracks.filter((t) => !isBlocked(t) && !offHome(t)); if (tracks.length < 3) return '';
        lists['reco' + i] = tracks;
        return shelf(s.title, tracks.slice(0, 14).map((t, j) => songCard(t, j, 'reco' + i)).join(''), i === 0 ? '<button data-reco="refresh">Refresh</button>' : '');
      }).join('');
    },
  };
  window.__tideReco = Reco;
  const baseShelves = window.moreShelves;
  window.moreShelves = () => { let own = ''; try { own = Reco.html(); } catch (_) {} return own + (baseShelves ? baseShelves() : ''); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-reco="refresh"]'); if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation(); D.recs = null; Reco.tries = 0; toast('Finding new music for you…'); Reco.build();
  }, true);
})();

// More of what people love in Spotify and Apple Music, in Tide: shelves made from your own listening (a mix for this
// time of day, heavy rotation, rediscover), your own station, finding a song by a line of its lyrics, searching and
// sorting inside a playlist, private sessions, and a song's link to share.
(() => {
  const DAY = 864e5;
  const uniq = (list) => { const seen = new Set(); return list.filter((t) => t && !seen.has(keyOf(t)) && seen.add(keyOf(t))); };
  const ok = (t) => t && !isBlocked(t) && !isHidden(t) && !offHome(t);
  const hist = () => (D.history || []).filter((h) => h && h.t);
  const shuffled = (list, seed) => { let x = seed || 1; const r = () => (x = (x * 16807) % 2147483647) / 2147483647; return list.map((t) => [r(), t]).sort((a, b) => a[0] - b[0]).map((p) => p[1]); };

  // ---------- Shelves from your own listening ----------
  const PARTS = [[5, 'Early Morning'], [9, 'Morning'], [12, 'Midday'], [17, 'Afternoon'], [21, 'Evening'], [24, 'Late Night']];
  const part = (h) => (h < 5 ? 'Late Night' : PARTS.find(([end]) => h < end)[1]);
  function dayMix() {
    const now = new Date(), p = part(now.getHours()), day = now.toLocaleDateString('en-US', { weekday: 'long' });
    const count = new Map();
    for (const h of hist()) { if (part(new Date(h.at).getHours()) !== p || !ok(h.t)) continue; const k = keyOf(h.t), c = count.get(k) || { t: h.t, n: 0 }; c.n++; count.set(k, c); }
    const mine = [...count.values()].sort((a, b) => b.n - a.n).map((c) => c.t).slice(0, 40);
    // A new order each day, the same all day.
    const tracks = shuffled(mine, Math.floor(Date.now() / DAY) + now.getHours() * 0 + p.length);
    return { id: 'daymix', kind: 'Made for you', name: `${day} ${p}`, tracks, art: tracks.find((t) => t.art)?.art || '', sub: `What you play in the ${p.toLowerCase()}` };
  }
  function heavy() {
    const since = Date.now() - 14 * DAY, count = new Map();
    for (const h of hist()) { if (h.at < since || !ok(h.t)) continue; const k = keyOf(h.t), c = count.get(k) || { t: h.t, n: 0 }; c.n++; count.set(k, c); }
    const tracks = [...count.values()].filter((c) => c.n >= 2).sort((a, b) => b.n - a.n).map((c) => c.t).slice(0, 40);
    return { id: 'heavy', kind: 'Made for you', name: 'Heavy Rotation', tracks, art: tracks[0]?.art || '', sub: 'Most played in the last two weeks' };
  }
  function rediscover() {
    const cut = Date.now() - 21 * DAY, seen = new Map();
    for (const h of hist()) { const k = keyOf(h.t), c = seen.get(k) || { t: h.t, n: 0, last: 0 }; c.n++; c.last = Math.max(c.last, h.at); seen.set(k, c); }
    let tracks = [...seen.values()].filter((c) => c.last < cut && ok(c.t)).sort((a, b) => b.n - a.n).map((c) => c.t);
    // Liked songs and favourites that haven't been played lately belong here too.
    const recent = new Set([...seen.values()].filter((c) => c.last >= cut).map((c) => keyOf(c.t)));
    tracks = uniq([...tracks, ...shuffled([...D.liked, ...D.taste.tracks].filter((t) => ok(t) && !recent.has(keyOf(t))), Math.floor(Date.now() / (7 * DAY)))]).slice(0, 40);
    return { id: 'rediscover', kind: 'Made for you', name: 'Rediscover', tracks, art: tracks[0]?.art || '', sub: 'Songs you loved and haven’t played in a while' };
  }
  const MADE = { daymix: dayMix, heavy, rediscover };
  const _collection0 = collection0;
  collection0 = function (id) { return MADE[id] ? MADE[id]() : _collection0(id); };

  window.moreShelves = () => {
    const cards = [];
    const seed = uniq([...(S.cur ? [S.cur] : []), ...hist().slice(0, 30).map((h) => h.t), ...D.liked, ...D.taste.tracks]).filter(ok);
    if (seed.length) cards.push(`<div class="card" data-x="station" role="button" tabindex="0"><div class="cvbox">${cover(seed[0].art, { label: 'Station', gray: true })}<span class="mix-label">Your Station</span><span class="mix-band"></span><button class="fab" data-x="station" aria-label="Play your station">${icon('play')}</button></div><b>Your Station</b><small>Endless, from what you love</small></div>`);
    for (const make of [dayMix, heavy, rediscover]) { const c = make(); if (c.tracks.length >= 4) cards.push(card(c.id, c.art, c.name, c.sub, { mix: true, label: c.name })); }
    return cards.length ? shelf('For you today', cards.join('')) : '';
  };
  /// Your Station: starts from a song you love (a different one each time) and lets autoplay carry on from there.
  function station() {
    const pool = uniq([...hist().slice(0, 60).map((h) => h.t), ...D.liked, ...D.taste.tracks]).filter(ok);
    if (!pool.length) return toast('Play or like a few songs first');
    const seed = pool[Math.floor(Math.random() * Math.min(pool.length, 40))];
    if (D.settings.autoplay === false) { D.settings.autoplay = true; save(); }
    playList([seed], 0, { id: 'radio', name: 'Your Station' }, { shuffle: false });
    toast('Your Station: starting with “' + seed.title + '”');
  }

  // ---------- Inside a playlist: search and sort ----------
  const SORTS = [['', 'Custom order'], ['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['length', 'Length'], ['plays', 'Most played'], ['recent', 'Recently played']];
  window.arrange = (c) => {
    if (View.cFor !== c.id) { View.cFor = c.id; View.cFilter = ''; View.cSort = ''; }
    let list = c.tracks;
    const q = low(View.cFilter || '').trim();
    if (q) { const words = q.split(/\s+/); list = list.filter((t) => { const s = low(t.title + ' ' + t.artist + ' ' + (t.album || '')); return words.every((w) => s.includes(w)); }); }
    const by = View.cSort;
    if (by) {
      const plays = new Map(), last = new Map();
      if (by === 'plays' || by === 'recent') for (const h of hist()) { const k = keyOf(h.t); plays.set(k, (plays.get(k) || 0) + 1); if (!last.has(k)) last.set(k, h.at); }
      const text = (f) => (a, b) => low(f(a) || '￿').localeCompare(low(f(b) || '￿'));
      const cmp = { title: text((t) => t.title), artist: (a, b) => text((t) => t.artist)(a, b) || text((t) => t.title)(a, b), album: (a, b) => text((t) => t.album)(a, b) || text((t) => t.title)(a, b),
        length: (a, b) => (a.duration || 0) - (b.duration || 0), plays: (a, b) => (plays.get(keyOf(b)) || 0) - (plays.get(keyOf(a)) || 0), recent: (a, b) => (last.get(keyOf(b)) || 0) - (last.get(keyOf(a)) || 0) }[by];
      if (cmp) list = [...list].sort(cmp);
    }
    return list;
  };
  window.cTools = (c) => c.tracks.length < 8 ? '' : `<span class="ctools"><label class="search-box cfilter">${icon('search')}<input id="cfilter" placeholder="Find in ${esc(c.kind === 'Artist' ? 'songs' : c.name)}" value="${esc(View.cFilter || '')}" autocomplete="off" spellcheck="false"></label>
    <select id="csort" aria-label="Sort">${SORTS.map(([v, n]) => `<option value="${v}"${(View.cSort || '') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></span>`;
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'cfilter') return;
    View.cFilter = e.target.value; const at = e.target.selectionStart; render.page();
    const box = $('#cfilter'); if (box) { box.focus(); box.setSelectionRange(at, at); }
  });
  document.addEventListener('change', (e) => { if (e.target.id === 'csort') { View.cSort = e.target.value; render.page(); } });

  // ---------- Find a song by a line of its lyrics ----------
  function byLyrics() {
    const st = { q: '', busy: false, hits: null };
    const draw = () => `<div class="ts"><h2>Find a song by its lyrics</h2><p class="muted">Type a line you remember.</p>
      <label class="search-box" style="height:44px;margin:12px 0">${icon('search')}<input data-in="q" value="${esc(st.q)}" placeholder="…and I think to myself, what a wonderful world" autocomplete="off" autofocus></label>
      <div class="ly-list">${st.busy ? '<p class="muted">Searching…</p>' : st.hits === null ? '' : st.hits.length ? st.hits.map((r, i) => `<button class="ly-row" data-a="play" data-v="${i}"><span><b>${esc(r.trackName)}</b><small>${esc([r.artistName, r.albumName].filter(Boolean).join(' · '))}</small>${r.line ? `<i>“${esc(r.line)}”</i>` : ''}</span><em>${icon('play')}</em></button>`).join('') : '<p class="muted">No song found with those words.</p>'}</div></div>`;
    let turn = 0, timer = 0;
    const refocus = () => { const box = $('.modal [data-in="q"]'); if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); } };
    Modal.open({ className: 'lyfix', state: st, render: draw, ins: {
      q: (v) => {
        st.q = v; clearTimeout(timer); const mine = ++turn; const q = v.trim(); if (q.length < 4) return;
        timer = setTimeout(async () => {
          st.busy = true; Modal.render(); refocus();
          const res = await Native.call('fetch', { url: 'https://lrclib.net/api/search?q=' + encodeURIComponent(q) }).catch(() => null);
          if (mine !== turn) return;
          let list = []; try { list = JSON.parse(res.body); } catch {}
          const words = low(q).split(/\s+/).filter((w) => w.length > 2), seen = new Set();
          st.hits = (Array.isArray(list) ? list : []).filter((r) => r && r.trackName && !r.instrumental && !seen.has(low(r.trackName + '|' + r.artistName)) && seen.add(low(r.trackName + '|' + r.artistName))).slice(0, 12).map((r) => {
            const lines = String(r.plainLyrics || '').split('\n'); let best = '', score = 0;
            for (const l of lines) { const n = words.filter((w) => low(l).includes(w)).length; if (n > score) { score = n; best = l.trim(); } }
            return { trackName: r.trackName, artistName: r.artistName, albumName: r.albumName, duration: r.duration, line: best.slice(0, 120), score };
          }).sort((a, b) => b.score - a.score);
          st.busy = false; Modal.render(); refocus();
        }, 500);
      },
    }, acts: {
      x: () => Modal.close(),
      play: (el) => { const r = st.hits[+el.dataset.v]; if (!r) return; Modal.close(); const t = findTrack(r.trackName, r.artistName) || { title: r.trackName, artist: r.artistName, album: r.albumName || '', duration: r.duration || 0, art: '' }; playList([t], 0, { id: 'radio', name: 'Radio' }, { shuffle: false }); },
    } });
  }

  // ---------- A song's link, to share ----------
  window.moreSongItems = (t) => {
    if (!t) return [];
    const id = t.videoId || (S.cur && keyOf(S.cur) === keyOf(t) ? (S.playingVideo || S.curVid) : '') || (D.resolved && D.resolved[keyOf(t)]);
    const share = () => { const text = /^[\w-]{6,20}$/.test(id || '') ? 'https://music.youtube.com/watch?v=' + id : 'https://music.youtube.com/search?q=' + encodeURIComponent(t.title + ' ' + t.artist); Native.call('copy', { text }).then(() => toast('Link copied'), () => toast('Could not copy')); };
    return [{ label: 'Copy song link', run: share }, { label: 'Go to artist', run: () => go('collection', 'artist:' + lead(t.artist)) }];
  };

  // ---------- Private session ----------
  const paintPrivate = () => document.documentElement.classList.toggle('private', !!D.settings.private);
  const setPrivate = (on) => { D.settings.private = !!on; save(); paintPrivate(); render.side(); toast(on ? 'Private session: nothing you play is remembered' : 'Private session ended'); };
  paintPrivate();
  const _side = render.side.bind(render);
  render.side = function () {
    _side();
    const b = $('#side .brand'); if (b && D.settings.private && !$('#side .priv')) b.insertAdjacentHTML('beforeend', '<button class="priv" data-x="private-off" title="Private session is on: click to end it">Private</button>');
  };
  const _settings = window.extrasSettings;
  window.extrasSettings = () => `<section><div><h3>Private session</h3><p>While on, what you play isn’t added to your history, stats, mixes or taste, and isn’t shown to Forma or Discord.</p></div><button class="switch${D.settings.private ? ' on' : ''}" data-x="private" role="switch" aria-checked="${!!D.settings.private}" aria-label="Private session"></button></section>` + (_settings ? _settings() : '');
  // A private session keeps what plays to this window.
  if (window.TideX && TideX.Discord) { const d = TideX.Discord, act = d.activity.bind(d); d.activity = () => (D.settings.private ? null : act()); }
  const _now = link.now.bind(link), _plays = link.plays.bind(link);
  link.now = function () { if (D.settings.private) return; return _now(); };
  link.plays = function () { if (D.settings.private) return; return _plays(); };

  document.addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]'); if (!x) return;
    const k = x.dataset.x;
    if (k === 'station') { e.stopPropagation(); station(); }
    else if (k === 'private') { setPrivate(!D.settings.private); x.classList.toggle('on', !!D.settings.private); x.setAttribute('aria-checked', String(!!D.settings.private)); }
    else if (k === 'private-off') setPrivate(false);
    else if (k === 'bylyrics') byLyrics();
  }, true);

  // The command palette knows the new things too.
  if (window.TideX && TideX.Pal) {
    const pal = TideX.Pal, base = pal.commands.bind(pal);
    pal.commands = () => [
      { n: 'Find a song by its lyrics…', k: 'Command', f: byLyrics }, { n: 'Play Your Station', k: 'Command', f: station },
      { n: D.settings.private ? 'End private session' : 'Start a private session', k: 'Command', f: () => setPrivate(!D.settings.private) },
      { n: 'Wrong lyrics? Choose others for this song', k: 'Command', f: () => lyrics.fix() },
      ...['daymix', 'heavy', 'rediscover'].map((id) => MADE[id]()).filter((c) => c.tracks.length >= 4).map((c) => ({ n: 'Mix: ' + c.name, k: 'Open', f: () => go('collection', c.id) })),
      ...base(),
    ];
  }
  window.TideMore = { dayMix, heavy, rediscover, station, byLyrics };
})();

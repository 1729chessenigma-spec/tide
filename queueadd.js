// Tide: put any playlist, mix, album, artist or smart playlist into the queue, in order or shuffled, after the current
// song or at the end. Right-click it anywhere (card, sidebar, tile), or use "+ Queue" on its page.
(() => {
  const mixUp = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const plural = (n) => n + ' song' + (n === 1 ? '' : 's');
  function qadd(id, { shuffle = false, next = false, play = false } = {}) {
    const c = collection(id); if (!c || !c.tracks || !c.tracks.length) { toast('Nothing to add there yet'); return 0; }
    let tracks = c.tracks.filter((t) => t && t.title && !isBlocked(t));
    if (shuffle) tracks = mixUp(tracks);
    if (play || !S.cur) { playList(tracks, 0, { id: c.id || id, name: c.name }, { shuffle: false }); toast(`Playing ${c.name}${shuffle ? ' (shuffled)' : ''}`); return tracks.length; }
    const have = new Set(Q.list.slice(Q.index + 1).map(keyOf));
    const fresh = tracks.filter((t) => !have.has(keyOf(t)));
    if (!fresh.length) { toast('Those songs are already in your queue'); return 0; }
    if (next) Q.list.splice(Q.index + 1, 0, ...fresh); else Q.list.push(...fresh);
    toast(`${next ? 'Plays next' : 'Added to queue'}: ${plural(fresh.length)} from ${c.name}${shuffle ? ' (shuffled)' : ''}`);
    render.panel(); render.bar();
    return fresh.length;
  }
  const items = (id) => [
    { label: 'Play', run: () => qadd(id, { play: true }) },
    { label: 'Shuffle play', run: () => qadd(id, { play: true, shuffle: true }) },
    { sep: true },
    { label: 'Add to queue, in order', run: () => qadd(id) },
    { label: 'Add to queue, shuffled', run: () => qadd(id, { shuffle: true }) },
    { label: 'Play next, in order', run: () => qadd(id, { next: true }) },
    { label: 'Play next, shuffled', run: () => qadd(id, { next: true, shuffle: true }) },
    { sep: true },
    ...radioItems(seedOfCollection(id)),
  ];
  window.__tideQueueAdd = qadd;

  // ---------- Radios: a song's endless "more like this", put in the queue in order or shuffled ----------
  async function qradio(seed, { shuffle = false, next = false } = {}) {
    if (!seed || !seed.title) return 0;
    toast(`Finding radio from “${seed.title}”…`);
    let id = seed.videoId || ''; try { id = id || await videoFor(seed); } catch (_) {}
    const list = id ? await Radio.pool(id) : [];
    const seen = new Set(Q.list.slice(Q.index + 1).map(keyOf)); if (S.cur) seen.add(keyOf(S.cur));
    let tracks = list.filter((x) => !isBlocked(x) && !isHidden(x) && !seen.has(keyOf(x)) && x.videoId !== id).slice(0, 40);
    if (shuffle) tracks = mixUp(tracks);
    if (!tracks.length) { toast('YouTube Music has no radio for that yet'); return 0; }
    if (!S.cur) { playList([seed, ...tracks], 0, { id: 'radio', name: 'Radio' }, { shuffle: false }); toast(`Radio from “${seed.title}”`); return tracks.length; }
    if (next) Q.list.splice(Q.index + 1, 0, ...tracks); else Q.list.push(...tracks);
    toast(`${next ? 'Plays next' : 'Added to queue'}: ${plural(tracks.length)} of radio from “${seed.title}”${shuffle ? ' (shuffled)' : ''}`);
    render.panel(); render.bar(); return tracks.length;
  }
  const radioItems = (seedOf) => [
    { label: 'Add its radio to queue', run: () => qradio(seedOf()) },
    { label: 'Add its radio, shuffled', run: () => qradio(seedOf(), { shuffle: true }) },
    { label: 'Play its radio next', run: () => qradio(seedOf(), { next: true }) },
  ];
  window.__tideRadioAdd = qradio;
  const seedOfCollection = (id) => () => { const c = collection(id); const ts = ((c && c.tracks) || []).filter((t) => t && t.title && !isBlocked(t)); return id.startsWith('artist:') ? ts[0] : ts[Math.floor(Math.random() * Math.min(ts.length, 20))]; };
  const stationSeed = () => { const pool = [...(D.history || []).slice(0, 60).map((h) => h.t || h), ...(D.liked || [])].filter((t) => t && t.title && !isBlocked(t)); return pool[Math.floor(Math.random() * Math.min(pool.length, 40))]; };
  // Your Station card.
  document.addEventListener('contextmenu', (e) => {
    const el = e.target.closest && e.target.closest('[data-x="station"]'); if (!el) return;
    e.preventDefault(); e.stopImmediatePropagation(); openMenu(radioItems(stationSeed).map((x) => ({ ...x, label: x.label.replace('its radio', 'Your Station') })), e.clientX, e.clientY);
  }, true);
  // A song's own menu gets the same three.
  const _mi = menuItems;
  menuItems = function (kind, title, artist) {
    const list = _mi(kind, title, artist);
    if (kind !== 'song') return list;
    const at = list.findIndex((x) => x && x.label === 'Start radio');
    const mine = [
      { label: 'Add radio to queue', run: () => qradio(findTrack(title, artist)) },
      { label: 'Add radio, shuffled', run: () => qradio(findTrack(title, artist), { shuffle: true }) },
      { label: 'Play radio next', run: () => qradio(findTrack(title, artist), { next: true }) },
    ];
    if (at >= 0) list.splice(at + 1, 0, ...mine); else list.push(...mine);
    return list;
  };
  // Right-click any playlist, mix, album or artist.
  document.addEventListener('contextmenu', (e) => {
    const el = e.target.closest && e.target.closest('[data-open]'); if (!el) return;
    const id = el.dataset.open; if (!id || id === 'search') return;
    let c; try { c = collection(id); } catch (_) { c = null; } if (!c || !c.tracks) return;
    e.preventDefault(); e.stopImmediatePropagation();
    let list = items(id);
    if (id.startsWith('artist:') && typeof menuItems === 'function') { try { list = list.concat([{ sep: true }], menuItems('artist', '', id.slice(7))); } catch (_) {} }
    if (el.classList.contains('lib-item') && window.__tidePinItem) list = list.concat([{ sep: true }, window.__tidePinItem(id)]);
    openMenu(list, e.clientX, e.clientY);
  }, true);
  // "+ Queue" on a collection's own page.
  const _page = PAGES.collection;
  PAGES.collection = function (...a) {
    const html = _page.apply(this, a);
    return html.replace(/(data-act="shuffle-c"[^>]*>[\s\S]*?<\/button>)/, '$1<button class="btn ghost small" data-q2="menu" title="Add to the queue, in order or shuffled">+ Queue</button>');
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-q2="menu"]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const r = b.getBoundingClientRect(); openMenu(items(View.id), r.left, r.bottom + 6);
  }, true);
})();

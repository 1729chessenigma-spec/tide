// Tide plus 2: playback speed, a loop between two points, a shuffle that spaces artists apart, undo for "Clear queue",
// notes and tags on songs, smart playlists that fill themselves from rules, play stats for a song, a daily listening
// goal, a gentle fade-in, a compact view, and a copy-as-CSV export.
(() => {
  const esc2 = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY = 864e5;
  // D is replaced by your saved data after this file loads, so everything below reads it fresh through these.
  const NT = () => (D.notes && typeof D.notes === 'object' ? D.notes : (D.notes = {}));
  const QH = () => (Array.isArray(D.qhist) ? D.qhist : (D.qhist = []));
  const CF = () => D.settings;
  const RATES = [0.75, 1, 1.25, 1.5, 2];
  const hist = () => (D.history || []).filter((h) => h && h.t);

  // ---------- Playback speed ----------
  const rate = () => CF().rate || 1;
  const sendRate = () => Native.call('rate', { v: rate() }).catch(() => {});
  function setRate(r) { CF().rate = r; save(); sendRate(); toast(r === 1 ? 'Normal speed' : `Speed ${r}×`); paintBar(); }
  function cycleRate(dir) { const i = Math.max(0, RATES.indexOf(rate())); setRate(RATES[(i + (dir || 1) + RATES.length) % RATES.length]); }

  // ---------- A–B loop ----------
  const L = { a: null, b: null, key: '' };
  const curKey = () => (S.cur ? keyOf(S.cur) : '');
  function loopStep() {
    if (!S.cur || S.ad) return toast('Play a song first');
    if (L.a == null) { L.a = posNow(); L.key = curKey(); toast('Loop start set. Press A again for the end'); }
    else if (L.b == null) { L.b = posNow(); if (L.b - L.a < 1) { L.b = null; return toast('Pick an end a little later'); } toast('Looping this part. Press A to clear'); seek(L.a); }
    else { L.a = L.b = null; toast('Loop cleared'); }
    paintBar();
  }
  setInterval(() => {
    if (L.key && L.key !== curKey()) { L.a = L.b = null; L.key = ''; paintBar(); }
    if (L.a != null && L.b != null && S.playing && !S.ad && posNow() >= L.b) seek(L.a);
  }, 250);

  // ---------- One tidy "playback tools" button in the bar ----------
  const _bar = render.bar.bind(render); let lastSong = '';
  const SPARK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/></svg>';
  render.bar = function () {
    _bar();
    // Once: Mini view (and a closed panel) set by a stray C key while typing is undone, so the panel is back.
    if (!CF().panelFix1) { CF().panelFix1 = 1; CF().miniView = false; CF().panel = true; save(); setTimeout(() => render.panel(), 0); }
    document.body.classList.toggle('mini-view', !!CF().miniView);   // your saved choice arrives after this file loads
    const l = $('#bar [data-act="lyrics"]');
    if (l && !$('#bar .x-tools')) l.insertAdjacentHTML('beforebegin', `<button class="icon-btn x-tools" data-act="tools" title="Speed and loop" aria-label="Speed and loop" aria-haspopup="menu">${icon('sliders')}<b class="tool-badge" hidden></b></button>`);
    paintBar();
    const k = curKey(); if (k !== lastSong) { lastSong = k; if (rate() !== 1) setTimeout(sendRate, 600); }
  };
  function paintBar() {
    const b = $('#bar .x-tools'); if (!b) return;
    const bits = []; if (rate() !== 1) bits.push(rate() + '×'); if (L.a != null) bits.push(L.b == null ? 'A…' : 'A↻B');
    const t = b.querySelector('.tool-badge'); t.textContent = bits.join(' '); t.hidden = !bits.length; b.classList.toggle('on', !!bits.length);
  }
  function toolsMenu(btn) {
    const r = btn.getBoundingClientRect(), cur = rate();
    openMenu([
      ...RATES.map((x) => ({ label: `${x === cur ? '✓  ' : '     '}${x === 1 ? 'Normal speed' : x + '× speed'}`, run: () => setRate(x) })),
      { sep: true },
      { label: L.a == null ? 'Loop a part: mark start (A)' : L.b == null ? 'Loop a part: mark end (A)' : 'Clear the loop (A)', run: loopStep },
    ], r.left, r.top - 8);
  }

  // ---------- Shuffle that spaces artists apart ----------
  const artistOf = (t) => low(lead(t.artist || ''));
  function spaced(list, start) {
    const left = list.slice(), out = []; let last = start || '', prev2 = '';
    while (left.length) {
      const count = {}; for (const t of left) count[artistOf(t)] = (count[artistOf(t)] || 0) + 1;
      // Prefer the artist with the most songs left, so the crowded ones are spread out rather than stranded at the end.
      const pick = (ok) => { let bi = -1; left.forEach((t, i) => { if (ok(t) && (bi < 0 || count[artistOf(t)] > count[artistOf(left[bi])])) bi = i; }); return bi; };
      let i = pick((t) => artistOf(t) !== last && artistOf(t) !== prev2);
      if (i < 0) i = pick((t) => artistOf(t) !== last);
      if (i < 0) i = 0;
      const [t] = left.splice(i, 1); out.push(t); prev2 = last; last = artistOf(t);
    }
    return out;
  }
  function spaceQueue() { if (CF().spaced === false || !Q.shuffle || Q.list.length < 4) return; const keep = Q.list.slice(0, Q.index + 1); Q.list = [...keep, ...spaced(Q.list.slice(Q.index + 1), artistOf(Q.list[Q.index] || {}))]; }
  const _playList = playList;
  playList = async function (...a) { const r = await _playList(...a); spaceQueue(); render.panel(); return r; };

  // ---------- Undo "Clear queue" ----------
  let cleared = null;
  const _act = act;
  act = function (a, b) {
    if (a === 'tools') return toolsMenu(b);
    if (a === 'loop-ab') return loopStep();
    if (a === 'q-clear') cleared = { tail: Q.list.slice(Q.index + 1), at: Date.now() };
    const r = _act(a, b);
    if (a === 'shuffle') { spaceQueue(); render.panel(); }
    if (a === 'q-clear' && cleared && cleared.tail.length) toast('Queue cleared. Press ⌘Z to bring it back');
    return r;
  };
  function undoClear() { if (!cleared || !cleared.tail.length || Date.now() - cleared.at > 10 * 60000) return false; Q.list.splice(Q.index + 1, 0, ...cleared.tail); toast(`Brought back ${cleared.tail.length} songs`); cleared = null; render.panel(); render.bar(); return true; }

  // ---------- Fade-in on resume ----------
  let fadeTimer = 0;
  const _toggle = toggle;
  toggle = function () {
    const will = !!S.cur && !S.playing && CF().fadeIn !== false;
    const r = _toggle();
    if (will) {
      clearInterval(fadeTimer); const target = S.volume, t0 = Date.now(); Native.call('volume', { v: 0 }).catch(() => {});
      fadeTimer = setInterval(() => { const f = Math.min(1, (Date.now() - t0) / 900); Native.call('volume', { v: target * f * f }).catch(() => {}); if (f >= 1) clearInterval(fadeTimer); }, 90);
    }
    return r;
  };

  // ---------- Notes and tags ----------
  const noteOf = (t) => NT()[keyOf(t)] || { note: '', tags: [] };
  const parseTags = (s) => [...new Set(String(s || '').split(',').map((x) => x.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 12);
  function notesModal(t) {
    const cur = noteOf(t), st = { note: cur.note || '', tags: (cur.tags || []).join(', ') };
    Modal.open({ className: 'wide', state: st, render: () => `<div class="ts"><h2>Notes &amp; tags</h2><p class="muted">${esc2(t.title)} · ${esc2(t.artist)}</p>
      <input class="imp-name" data-in="tags" placeholder="Tags, separated by commas (road trip, focus, wedding)" value="${esc2(st.tags)}" autocomplete="off">
      <textarea class="imp-text" data-in="note" rows="5" placeholder="A note to yourself about this song">${esc2(st.note)}</textarea>
      <div class="ts-foot"><span class="muted">Tags can drive smart playlists.</span><button class="btn" data-a="go">Save</button></div></div>`,
      ins: { tags: (v) => { st.tags = v; }, note: (v) => { st.note = v; } },
      acts: { go: () => { const tags = parseTags(st.tags), note = st.note.trim(); if (tags.length || note) NT()[keyOf(t)] = { note, tags, title: t.title, artist: t.artist }; else delete NT()[keyOf(t)]; save(); Modal.close(); toast('Saved'); } } });
  }

  // ---------- Play stats for one song ----------
  function statsModal(t) {
    const k = keyOf(t), plays = hist().filter((h) => keyOf(h.t) === k).map((h) => h.at).sort((a, b) => a - b);
    const when = (x) => new Date(x).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const byMonth = {}; for (const x of plays) { const m = new Date(x).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }); byMonth[m] = (byMonth[m] || 0) + 1; }
    const best = Object.entries(byMonth).sort((a, b) => b[1] - a[1])[0];
    const n = noteOf(t);
    Modal.open({ className: 'wide', render: () => `<div class="ts"><h2>${esc2(t.title)}</h2><p class="muted">${esc2(t.artist)}</p>
      ${plays.length ? `<div class="ps-grid"><div><b>${plays.length}</b><small>plays</small></div><div><b>${when(plays[0])}</b><small>first played</small></div><div><b>${when(plays[plays.length - 1])}</b><small>last played</small></div><div><b>${best ? best[0] : '–'}</b><small>busiest month${best ? ` (${best[1]})` : ''}</small></div></div>` : '<p class="muted">Tide hasn’t logged a play of this song yet.</p>'}
      ${n.tags && n.tags.length ? `<p>${n.tags.map((x) => `<span class="chip2">#${esc2(x)}</span>`).join(' ')}</p>` : ''}${n.note ? `<p class="muted">${esc2(n.note)}</p>` : ''}</div>` });
  }

  // ---------- Smart playlists ----------
  function smartTracks(r) {
    const plays = new Map(), last = new Map();
    for (const h of hist()) { const k = keyOf(h.t); plays.set(k, (plays.get(k) || 0) + 1); last.set(k, Math.max(last.get(k) || 0, h.at)); }
    const likedSet = new Set(D.liked.map(keyOf)), now = Date.now(), a = low(r.artist || ''), tag = low(r.tag || '');
    let out = allKnown().filter((t) => {
      if (isBlocked(t)) return false;
      const k = keyOf(t);
      if (a && !low(t.artist || '').includes(a)) return false;
      if (tag && !(noteOf(t).tags || []).includes(tag)) return false;
      if (r.liked && !likedSet.has(k)) return false;
      if (r.minRating && (noteOf(t).rating || 0) < r.minRating) return false;
      if (r.minPlays && (plays.get(k) || 0) < r.minPlays) return false;
      if (r.quietDays && (last.get(k) || 0) > now - r.quietDays * DAY) return false;
      if (r.recentDays && (last.get(k) || 0) < now - r.recentDays * DAY) return false;
      return true;
    });
    out.sort((x, y) => (plays.get(keyOf(y)) || 0) - (plays.get(keyOf(x)) || 0));
    return out.slice(0, r.limit || 50);
  }
  function refreshSmart(quiet) {
    let changed = false;
    for (const sp of D.playlists.filter((p) => p.smart)) { const t = smartTracks(sp.smart); if (t.length !== sp.tracks.length || t.some((x, i) => keyOf(x) !== keyOf(sp.tracks[i]))) { sp.tracks = t; sp.art = t.find((x) => x.art)?.art || sp.art || ''; changed = true; } }
    if (changed) { save(); if (!quiet) { render.side(); } }
  }
  function smartModal() {
    const st = { name: '', artist: '', tag: '', minPlays: '', quietDays: '', recentDays: '', liked: false, limit: '50', minRating: '' };
    const num = (v) => Math.max(0, parseInt(v, 10) || 0);
    Modal.open({ className: 'wide', state: st, render: () => `<div class="ts"><h2>Smart playlist</h2><p class="muted">Fills itself from your listening and keeps up to date. Leave a rule empty to ignore it.</p>
      <input class="imp-name" data-in="name" placeholder="Name (Rediscover, Heavy on Fridays…)" value="${esc2(st.name)}" autocomplete="off">
      <div class="sm-grid"><label>Artist contains<input data-in="artist" value="${esc2(st.artist)}" autocomplete="off"></label><label>Has tag<input data-in="tag" value="${esc2(st.tag)}" autocomplete="off"></label>
      <label>Played at least (times)<input data-in="minPlays" inputmode="numeric" value="${esc2(st.minPlays)}"></label><label>Not played for (days)<input data-in="quietDays" inputmode="numeric" value="${esc2(st.quietDays)}"></label>
      <label>Played within (days)<input data-in="recentDays" inputmode="numeric" value="${esc2(st.recentDays)}"></label><label>Up to (songs)<input data-in="limit" inputmode="numeric" value="${esc2(st.limit)}"></label><label>Rated at least (stars, 1–5)<input data-in="minRating" inputmode="numeric" value="${esc2(st.minRating)}"></label></div>
      <label class="sm-check"><input type="checkbox" data-in="liked"${st.liked ? ' checked' : ''}> Only songs I’ve liked</label>
      <div class="ts-foot"><span class="muted" id="sm-n"></span><button class="btn" data-a="go">Create</button></div></div>`,
      ins: { name: (v) => { st.name = v; }, artist: (v) => { st.artist = v; cnt(); }, tag: (v) => { st.tag = v; cnt(); }, minPlays: (v) => { st.minPlays = v; cnt(); }, quietDays: (v) => { st.quietDays = v; cnt(); }, recentDays: (v) => { st.recentDays = v; cnt(); }, limit: (v) => { st.limit = v; cnt(); }, minRating: (v) => { st.minRating = v; cnt(); }, liked: (v, el) => { st.liked = !!el.checked; cnt(); } },
      acts: { go: () => {
        const rules = rulesOf(); const tracks = smartTracks(rules);
        const p = { id: 'tide:' + uid(), name: st.name.trim() || 'Smart playlist', art: tracks.find((x) => x.art)?.art || '', tracks, smart: rules };
        D.playlists.unshift(p); save(); render.side(); Modal.close(); toast(`${p.name}: ${tracks.length} songs`); go('collection', p.id);
      } } });
    function rulesOf() { return { artist: st.artist.trim(), tag: st.tag.trim().toLowerCase(), minPlays: num(st.minPlays), quietDays: num(st.quietDays), recentDays: num(st.recentDays), liked: !!st.liked, limit: num(st.limit) || 50, minRating: Math.min(5, num(st.minRating)) }; }
    function cnt() { const n = Modal.el && Modal.el.querySelector('#sm-n'); if (n) n.textContent = `${smartTracks(rulesOf()).length} songs match`; }
    setTimeout(cnt, 50);
  }
  setTimeout(() => refreshSmart(true), 4000); setInterval(() => refreshSmart(), 5 * 60000);

  // ---------- Library header button ----------
  const _side = render.side.bind(render);
  render.side = function () {
    _side();
    const head = $('#side .lib-head'); if (head && !head.querySelector('.lib-smart')) head.insertAdjacentHTML('beforeend', `<button class="lib-sort lib-smart" data-p2="smart" title="New smart playlist" aria-label="New smart playlist">${SPARK}</button>`);
  };
  render.side();

  // ---------- Song menu items ----------
  const _items = window.moreSongItems;
  window.moreSongItems = (t) => [...(_items ? _items(t) : []), ...(t ? [{ label: 'Notes & tags…', run: () => notesModal(t) }, { label: 'Play stats', run: () => statsModal(t) }] : [])];

  // ---------- Daily goal ----------
  const todayMin = () => { const s = new Date(); s.setHours(0, 0, 0, 0); return Math.round(hist().filter((h) => h.at >= s.getTime()).reduce((n, h) => n + (+h.t.duration || 210), 0) / 60); };
  let goalDay = '';
  setInterval(() => { const g = CF().goalMin || 0; if (!g || !S.playing) return; const d = new Date().toDateString(); if (goalDay === d) return; if (todayMin() >= g) { goalDay = d; toast(`Daily goal reached: ${g} minutes of music`); } }, 20000);

  // ---------- Compact view ----------
  const setCompact = (on) => { document.body.classList.toggle('mini-view', on); CF().miniView = on; save(); };

  // ---------- Export as CSV ----------
  function csv() {
    const q = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const rows = [['list', 'title', 'artist', 'album', 'tags', 'note']];
    const add = (name, tracks) => tracks.forEach((t) => { const n = noteOf(t); rows.push([name, t.title, t.artist, t.album || '', (n.tags || []).join(' '), n.note || '']); });
    add('Liked Songs', D.liked); D.playlists.forEach((p) => add(p.name, p.tracks));
    Native.call('copy', { text: rows.map((r) => r.map(q).join(',')).join('\n') }).then(() => toast(`Copied ${rows.length - 1} rows as CSV`)).catch(() => toast('Couldn’t copy'));
  }

  // ---------- Settings section ----------
  window.plusSettings = () => {
    const g = CF().goalMin || 0, tags = {}; for (const v of Object.values(NT())) for (const x of v.tags || []) tags[x] = (tags[x] || 0) + 1;
    return `<section class="wide" id="plus2"><div class="appear"><h3>Listening comforts</h3><p>Speed, loops, fade-in and a daily goal. Keys: <kbd>,</kbd> slower · <kbd>.</kbd> faster · <kbd>A</kbd> loop a part · <kbd>C</kbd> mini view · <kbd>⌘</kbd><kbd>Z</kbd> undo Clear queue.</p></div>
      <div class="p2-rows">
        <div><b>Speed</b><span>${RATES.map((r) => `<button class="chip2${rate() === r ? ' on' : ''}" data-p2="rate" data-v="${r}">${r}×</button>`).join('')}</span></div>
        <div><b>Fade in when resuming</b><button class="chip2${CF().fadeIn !== false ? ' on' : ''}" data-p2="fade">${CF().fadeIn !== false ? 'On' : 'Off'}</button></div>
        <div><b>Spread artists apart when shuffling</b><button class="chip2${CF().spaced !== false ? ' on' : ''}" data-p2="spaced">${CF().spaced !== false ? 'On' : 'Off'}</button></div>
        <div><b>Daily goal</b><span>${[0, 30, 60, 120].map((m) => `<button class="chip2${g === m ? ' on' : ''}" data-p2="goal" data-v="${m}">${m ? m + ' min' : 'Off'}</button>`).join('')}${g ? `<small class="muted"> Today: ${todayMin()} of ${g} min</small>` : ''}</span></div>
        <div><b>Mini view (hides the sidebar and panel) · ⌘⌥M</b><button class="chip2${CF().miniView ? ' on' : ''}" data-p2="compact">${CF().miniView ? 'On' : 'Off'}</button></div>
        <div><b>Smart playlist</b><button class="chip2" data-p2="smart">Create…</button></div>
        <div><b>Your library</b><button class="chip2" data-p2="csv">Copy as CSV</button></div>
        ${Object.keys(tags).length ? `<div><b>Your tags</b><span>${Object.entries(tags).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<button class="chip2" data-p2="tag" data-v="${esc2(k)}">#${esc2(k)} ${n}</button>`).join('')}</span></div>` : ''}
      </div></section>`;
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-p2]'); if (!b) return;
    const k = b.dataset.p2, v = b.dataset.v;
    if (k === 'smart') smartModal();
    else if (k === 'rate') { setRate(+v); go('settings'); }
    else if (k === 'fade') { CF().fadeIn = CF().fadeIn === false; save(); go('settings'); }
    else if (k === 'spaced') { CF().spaced = CF().spaced === false; save(); go('settings'); }
    else if (k === 'goal') { CF().goalMin = +v; save(); go('settings'); }
    else if (k === 'compact') { setCompact(!CF().miniView); go('settings'); }
    else if (k === 'csv') csv();
    else if (k === 'tag') { const tr = allKnown().filter((t) => (noteOf(t).tags || []).includes(v)); if (tr.length) { playList(tr, 0, { id: 'tag:' + v, name: '#' + v }); toast(`Playing #${v}: ${tr.length} songs`); } }
  });

  // ---------- Keys ----------
  document.addEventListener('keydown', (e) => {
    if (e.target.matches && e.target.matches('input, textarea')) return;
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { if (undoClear()) e.preventDefault(); return; }
    // Mini view is Command-Option-M now: a lone C (easily typed while the search box redraws) changed the layout.
    if (e.metaKey && e.altKey && e.code === 'KeyM') { e.preventDefault(); setCompact(!document.body.classList.contains('mini-view')); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ',') cycleRate(-1); else if (e.key === '.') cycleRate(1);
    else if (e.key === 'a' || e.key === 'A') loopStep();
  });
  if (rate() !== 1) setTimeout(sendRate, 3500);
  render.bar();
})();

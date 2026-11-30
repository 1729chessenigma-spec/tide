// Tide plus 3: star ratings, number keys to jump through a song, a screen-reader announcement for each new song,
// recent queues you can bring back, a library duplicate finder, artist stats, a listening heatmap, and home shelves
// for "on this day" and your tags.
(() => {
  const esc2 = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY = 864e5;
  // D is replaced by your saved data after this file loads, so everything below reads it fresh through these.
  const NT = () => (D.notes && typeof D.notes === 'object' ? D.notes : (D.notes = {}));
  const QH = () => (Array.isArray(D.qhist) ? D.qhist : (D.qhist = []));
  const CF = () => D.settings;
  const hist = () => (D.history || []).filter((h) => h && h.t);
  const okT = (t) => t && !isBlocked(t) && !isHidden(t);
  const slim = (t) => ({ title: t.title, artist: t.artist, album: t.album || '', art: t.art || '', duration: t.duration || 0, videoId: t.videoId || '' });
  const noteOf = (t) => NT()[keyOf(t)] || {};

  // ---------- Star ratings ----------
  function rate(t, n) {
    const k = keyOf(t), cur = NT()[k] || { note: '', tags: [] };
    if (n) NT()[k] = { ...cur, rating: n, title: t.title, artist: t.artist }; else { delete cur.rating; if ((cur.tags && cur.tags.length) || cur.note) NT()[k] = cur; else delete NT()[k]; }
    save();
  }
  function rateModal(t) {
    const draw = () => { const r = noteOf(t).rating || 0; return `<div class="ts"><h2>Rate</h2><p class="muted">${esc2(t.title)} · ${esc2(t.artist)}</p><div class="stars">${[1, 2, 3, 4, 5].map((n) => `<button class="star${n <= r ? ' on' : ''}" data-a="s${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div><div class="ts-foot"><button class="btn ghost" data-a="s0">Clear</button><button class="btn" data-a="x">Done</button></div></div>`; };
    const acts = { x: () => Modal.close() }; for (let n = 0; n <= 5; n++) acts['s' + n] = () => { rate(t, n); Modal.render(); if (n) toast(`${n} star${n > 1 ? 's' : ''}`); };
    Modal.open({ className: 'wide', render: draw, acts });
  }

  // ---------- Jump with number keys; bigger seeks ----------
  document.addEventListener('keydown', (e) => {
    if (e.target.matches && e.target.matches('input, textarea')) return;
    if (e.metaKey || e.ctrlKey || e.altKey || !S.cur || S.ad || !S.duration) return;
    if (/^[0-9]$/.test(e.key) && !e.shiftKey) { e.preventDefault(); seek(S.duration * (+e.key / 10)); }
    else if (e.shiftKey && e.key === 'ArrowRight') { e.preventDefault(); seek(Math.min(S.duration, posNow() + 30)); }
    else if (e.shiftKey && e.key === 'ArrowLeft') { e.preventDefault(); seek(Math.max(0, posNow() - 30)); }
  }, true);

  // ---------- Screen-reader announcement ----------
  const live = document.createElement('div'); live.setAttribute('aria-live', 'polite'); live.setAttribute('role', 'status'); live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
  document.body.appendChild(live);
  let lastK = ''; setInterval(() => { const k = S.cur ? keyOf(S.cur) : ''; if (k && k !== lastK) { lastK = k; live.textContent = `Now playing ${S.cur.title}${S.cur.artist ? ' by ' + S.cur.artist : ''}`; } }, 700);

  // ---------- Recent queues ----------
  const _playList = playList;
  playList = async function (list, ...rest) {
    try { if (Q.list.length >= 3 && S.cur) { const sig = Q.list.map((t) => keyOf(t)).join('|'); if (!QH().length || QH()[0].sig !== sig) { QH().unshift({ sig, at: Date.now(), name: (Q.origin && Q.origin.name) || 'Queue', tracks: Q.list.slice(0, 80).map(slim) }); QH().length = Math.min(QH().length, 6); save(); } } } catch (_) {}
    return _playList(list, ...rest);
  };

  // ---------- Duplicate finder ----------
  function dupReport() {
    const where = new Map();
    const add = (name, t) => { const k = keyOf(t), e = where.get(k) || { t, lists: new Set() }; e.lists.add(name); where.set(k, e); };
    D.liked.forEach((t) => add('Liked Songs', t)); D.playlists.forEach((p) => p.tracks.forEach((t) => add(p.name, t)));
    const multi = [...where.values()].filter((e) => e.lists.size >= 3).sort((a, b) => b.lists.size - a.lists.size).slice(0, 25);
    let inner = 0; for (const p of D.playlists) { const seen = new Set(); for (const t of p.tracks) { const k = keyOf(t); if (seen.has(k)) inner++; seen.add(k); } }
    Modal.open({ className: 'wide', render: () => `<div class="ts"><h2>Library duplicates</h2><p class="muted">${inner ? `${inner} repeated song${inner > 1 ? 's' : ''} inside single playlists.` : 'No playlist repeats a song within itself.'}</p>
      ${multi.length ? `<p class="muted">In three or more places:</p><div class="dups">${multi.map((e) => `<div><b>${esc2(e.t.title)}</b><small>${esc2(e.t.artist)} · ${e.lists.size} lists</small></div>`).join('')}</div>` : ''}
      <div class="ts-foot"><span class="muted"></span>${inner ? '<button class="btn" data-a="fix">Remove repeats</button>' : '<button class="btn" data-a="x">Done</button>'}</div></div>`,
      acts: { x: () => Modal.close(), fix: () => { for (const p of D.playlists) { const seen = new Set(); p.tracks = p.tracks.filter((t) => { const k = keyOf(t); if (seen.has(k)) return false; seen.add(k); return true; }); } save(); render.side(); Modal.close(); toast('Removed repeats from your playlists'); } } });
  }

  // ---------- Artist stats ----------
  function artistModal(t) {
    const a = low(lead(t.artist || '')), mine = hist().filter((h) => low(lead(h.t.artist || '')) === a);
    const songs = new Map(); for (const h of mine) { const k = keyOf(h.t), c = songs.get(k) || { t: h.t, n: 0 }; c.n++; songs.set(k, c); }
    const top = [...songs.values()].sort((x, y) => y.n - x.n).slice(0, 6);
    const first = mine.length ? new Date(Math.min(...mine.map((h) => h.at))).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '–';
    const liked = D.liked.filter((x) => low(lead(x.artist || '')) === a).length;
    Modal.open({ className: 'wide', render: () => `<div class="ts"><h2>${esc2(lead(t.artist))}</h2>
      <div class="ps-grid"><div><b>${mine.length}</b><small>plays</small></div><div><b>${songs.size}</b><small>different songs</small></div><div><b>${liked}</b><small>liked</small></div><div><b>${first}</b><small>listening since</small></div></div>
      ${top.length ? `<div class="dups">${top.map((c, i) => `<div><b>${i + 1}. ${esc2(c.t.title)}</b><small>${c.n} play${c.n > 1 ? 's' : ''}</small></div>`).join('')}</div>` : '<p class="muted">No plays logged yet.</p>'}</div>` });
  }

  // ---------- Song menu ----------
  const _items = window.moreSongItems;
  window.moreSongItems = (t) => [...(_items ? _items(t) : []), ...(t ? [{ label: noteOf(t).rating ? `Rating: ${'★'.repeat(noteOf(t).rating)} (change)` : 'Rate…', run: () => rateModal(t) }, { label: 'Artist stats', run: () => artistModal(t) }] : [])];

  // ---------- Listening heatmap, in Settings ----------
  function heat() {
    const h = hist(); if (!h.length) return '<p class="muted">Your listening map appears once Tide has logged some plays.</p>';
    const start = new Date(); start.setHours(0, 0, 0, 0); const weeks = 20, dow = (start.getDay() + 6) % 7; start.setDate(start.getDate() - dow - (weeks - 1) * 7);
    const per = {}; for (const x of h) { const d = new Date(x.at); d.setHours(0, 0, 0, 0); const k = d.getTime(); per[k] = (per[k] || 0) + (+x.t.duration || 210); }
    const max = Math.max(1, ...Object.values(per)); let cells = '';
    for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
      const day = new Date(start); day.setDate(start.getDate() + w * 7 + d); const v = per[day.getTime()] || 0, future = day.getTime() > Date.now();
      const lvl = future ? -1 : v ? 1 + Math.min(3, Math.floor((v / max) * 3.99)) : 0;
      cells += `<i class="hm l${lvl}" title="${day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${Math.round(v / 60)} min"></i>`;
    }
    const hours = new Array(24).fill(0); h.forEach((x) => hours[new Date(x.at).getHours()]++); const hm = Math.max(1, ...hours);
    const days = new Set(Object.keys(per).map(Number)); let streak = 0; const c = new Date(); c.setHours(0, 0, 0, 0); if (!days.has(c.getTime())) c.setDate(c.getDate() - 1); while (days.has(c.getTime())) { streak++; c.setDate(c.getDate() - 1); }
    return `<div class="heat">${cells}</div><p class="muted">${streak ? `${streak}-day listening streak` : 'No streak right now'} · busiest hour ${(hours.indexOf(hm) % 12) || 12}${hours.indexOf(hm) < 12 ? 'am' : 'pm'}</p>
      <div class="hours">${hours.map((n, i) => `<i style="height:${Math.max(2, Math.round((n / hm) * 34))}px" title="${i}:00 · ${n} plays"></i>`).join('')}</div>`;
  }

  // ---------- Settings section ----------
  const _ps = window.plusSettings;
  window.plusSettings = () => (_ps ? _ps() : '') + `<section class="wide" id="plus3"><div class="appear"><h3>Your listening</h3><p>A map of the last 20 weeks, plus tools for tidying and reviving your library. Keys: <kbd>0</kbd>–<kbd>9</kbd> jump through a song · <kbd>⇧</kbd><kbd>←</kbd><kbd>→</kbd> skip 30 seconds.</p></div>
    ${heat()}
    <div class="p2-rows"><div><b>Duplicate finder</b><button class="chip2" data-p3="dups">Check library</button></div>
    ${QH().length ? `<div><b>Recent queues</b><span>${QH().map((q, i) => `<button class="chip2" data-p3="queue" data-v="${i}" title="${q.tracks.length} songs">${esc2(String(q.name).slice(0, 22))} · ${new Date(q.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</button>`).join('')}</span></div>` : ''}</div></section>`;
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-p3]'); if (!b) return;
    if (b.dataset.p3 === 'dups') dupReport();
    else if (b.dataset.p3 === 'queue') { const q = QH()[+b.dataset.v]; if (q) { _playList(q.tracks, 0, { id: 'qh', name: q.name }, { shuffle: false }); toast(`Restored “${q.name}”`); } }
  });

  // ---------- Home shelves: on this day, your tags ----------
  const MADE3 = {
    onthisday() {
      const out = [], seen = new Set(), now = Date.now();
      for (const back of [7, 30, 91, 182, 365, 730]) for (const h of hist()) { const d = (now - h.at) / DAY; if (Math.abs(d - back) <= 1.2 && okT(h.t) && !seen.has(keyOf(h.t))) { seen.add(keyOf(h.t)); out.push(h.t); } }
      return { id: 'onthisday', kind: 'Made for you', name: 'On this day', tracks: out.slice(0, 40), art: out.find((t) => t.art)?.art || '', sub: 'What you played around now, before' };
    },
    tag(v) { const tr = allKnown().filter((t) => (noteOf(t).tags || []).includes(v)); return { id: 'tag:' + v, kind: 'Tag', name: '#' + v, tracks: tr, art: tr.find((t) => t.art)?.art || '', sub: `${tr.length} songs you tagged` }; },
    top() { const tr = allKnown().filter((t) => (noteOf(t).rating || 0) >= 4).sort((a, b) => noteOf(b).rating - noteOf(a).rating); return { id: 'rated', kind: 'Made for you', name: 'Your 4 and 5 stars', tracks: tr, art: tr.find((t) => t.art)?.art || '', sub: `${tr.length} songs you rated highly` }; },
  };
  const _c0 = collection0;
  collection0 = function (id) { if (id === 'onthisday') return MADE3.onthisday(); if (id === 'rated') return MADE3.top(); if (typeof id === 'string' && id.startsWith('tag:')) return MADE3.tag(id.slice(4)); return _c0(id); };
  const _ms = window.moreShelves;
  window.moreShelves = () => {
    const base = _ms ? _ms() : '', cards = [];
    const otd = MADE3.onthisday(); if (otd.tracks.length >= 3) cards.push(card(otd.id, otd.art, otd.name, otd.sub, { mix: true, label: otd.name }));
    const rated = MADE3.top(); if (rated.tracks.length >= 3) cards.push(card(rated.id, rated.art, rated.name, rated.sub, { mix: true, label: rated.name }));
    const tags = new Set(); for (const v of Object.values(NT())) for (const x of v.tags || []) tags.add(x);
    for (const x of [...tags].slice(0, 6)) { const c = MADE3.tag(x); if (c.tracks.length) cards.push(card(c.id, c.art, c.name, c.sub, { mix: true, label: c.name })); }
    return base + (cards.length ? shelf('From your notes & memories', cards.join('')) : '');
  };
})();

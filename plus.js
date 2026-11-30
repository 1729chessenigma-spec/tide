// Tide plus: a library you can filter, sort and pin; playlists you can import, export and tidy; a hover time on the
// seek bar and a wheel on the volume; the next songs looked up ahead of time; and a lighter, calmer page.
(() => {
  const esc2 = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // D is replaced by saved data after this file loads, so pins are always read through here.
  const PINS = () => (Array.isArray(D.pins) ? D.pins : (D.pins = []));
  const lib = { q: '', sort: D.settings.libSort || 'recent' };
  const SORT = [['recent', 'Recents'], ['az', 'A–Z'], ['type', 'Type']];

  // ---------- Library: filter, sort, pin ----------
  const _side = render.side.bind(render);
  render.side = function () {
    _side();
    const head = $('#side .lib-head'), list = $('#side .lib-list'); if (!head || !list) return;
    if (!head.querySelector('.lib-sort')) head.insertAdjacentHTML('beforeend', `<button class="lib-sort" data-p="sort" title="Sort: ${SORT.find((s) => s[0] === lib.sort)[1]}" aria-label="Sort library"><svg class="i" viewBox="0 0 24 24"><path d="M4 7h16M7 12h10M10 17h4"/></svg></button><button class="lib-sort" data-p="import" title="Import a playlist from text" aria-label="Import playlist"><svg class="i" viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></button>`);
    if (!$('#side .lib-find') && list.children.length > 5) head.insertAdjacentHTML('afterend', `<label class="lib-find"><input id="libq" placeholder="Filter your library" autocomplete="off" value="${esc2(lib.q)}"></label>`);
    const items = [...list.children];
    const id = (el) => el.dataset.open, name = (el) => (el.querySelector('b')?.textContent || '').toLowerCase();
    const type = (el) => (el.querySelector('small')?.textContent || '').startsWith('Artist') ? 1 : 0;
    if (lib.sort === 'az') items.sort((a, b) => (id(a) === 'liked' ? -1 : id(b) === 'liked' ? 1 : name(a).localeCompare(name(b))));
    else if (lib.sort === 'type') items.sort((a, b) => type(a) - type(b));
    items.sort((a, b) => (PINS().includes(id(b)) ? 1 : 0) - (PINS().includes(id(a)) ? 1 : 0));
    const q = lib.q.trim().toLowerCase();
    for (const el of items) {
      list.appendChild(el);
      el.hidden = !!q && !name(el).includes(q);
      const pinned = PINS().includes(id(el)); el.classList.toggle('pinned', pinned);
    }
  };
  document.addEventListener('input', (e) => { if (e.target.id !== 'libq') return; lib.q = e.target.value; const at = e.target.selectionStart; render.side(); const b = $('#libq'); if (b) { b.focus(); b.setSelectionRange(at, at); } });
  document.addEventListener('contextmenu', (e) => {
    const el = e.target.closest && e.target.closest('.lib-item'); if (!el) return; e.preventDefault();
    const id = el.dataset.open;
    openMenu([pinItem(id)], e.clientX, e.clientY);
  });
  const pinItem = (id) => { const pinned = PINS().includes(id); return { label: pinned ? 'Unpin from top' : 'Pin to top', run: () => { D.pins = pinned ? PINS().filter((x) => x !== id) : [...PINS(), id]; save(); render.side(); } }; };
  window.__tidePinItem = pinItem;
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-p]'); if (!b) return;
    const k = b.dataset.p;
    if (k === 'sort') { const i = SORT.findIndex((s) => s[0] === lib.sort); lib.sort = SORT[(i + 1) % SORT.length][0]; D.settings.libSort = lib.sort; save(); render.side(); toast('Library sorted by ' + SORT.find((s) => s[0] === lib.sort)[1]); }
    else if (k === 'import') importText();
    else if (k === 'export') exportList();
    else if (k === 'dedupe') dedupe();
  });

  // ---------- Playlists: import, export, tidy ----------
  const parseLine = (raw) => {
    let l = raw.replace(/^\s*(\d+[.)]|[-*•])\s+/, '').trim(); if (!l) return null;
    let a = null;
    if (/^"/.test(l) || (l.includes(',') && !/ - /.test(l))) { a = l.match(/^"?([^",]+)"?\s*,\s*"?([^"]+)"?/); if (a) return { title: a[1].trim(), artist: a[2].trim() }; }
    a = l.split(/\s+[-–—]\s+|\s+by\s+/i); if (a.length >= 2) return { title: a[0].trim(), artist: a.slice(1).join(' - ').trim() };
    return { title: l, artist: '' };
  };
  function importText() {
    const st = { text: '', name: '' };
    Modal.open({ className: 'wide', state: st, render: () => `<div class="ts"><h2>Import a playlist</h2><p class="muted">One song per line, like <i>Title - Artist</i> (a CSV of title,artist works too). Tide finds each one as it plays.</p>
      <input class="imp-name" data-in="name" placeholder="Playlist name" value="${esc2(st.name)}" autocomplete="off">
      <textarea class="imp-text" data-in="text" rows="10" placeholder="Chest Pain (I Love) - Malcolm Todd&#10;Earrings - Malcolm Todd">${esc2(st.text)}</textarea>
      <div class="ts-foot"><span class="muted">${st.text.split('\\n').map(parseLine).filter(Boolean).length} songs</span><button class="btn" data-a="go">Import</button></div></div>`,
      ins: { name: (v) => { st.name = v; }, text: (v) => { st.text = v; const n = Modal.el.querySelector('.ts-foot .muted'); if (n) n.textContent = v.split('\n').map(parseLine).filter(Boolean).length + ' songs'; } },
      acts: { go: () => {
        const tracks = st.text.split('\n').map(parseLine).filter(Boolean).slice(0, 500).map((p) => ({ title: p.title, artist: p.artist, album: '', art: '', duration: 0 }));
        if (!tracks.length) return toast('Paste some songs first');
        const p = { id: 'tide:' + uid(), name: st.name.trim() || 'Imported ' + new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), art: '', tracks };
        D.playlists.unshift(p); save(); Modal.close(); render.side(); go('collection', p.id); toast(`Imported ${tracks.length} songs`);
      } } });
  }
  const listFor = () => (View.id === 'liked' ? D.liked : (D.playlists.find((p) => p.id === View.id) || {}).tracks);
  function exportList() {
    const tracks = listFor(); if (!tracks || !tracks.length) return toast('Nothing to export');
    Native.call('copy', { text: tracks.map((t) => t.title + (t.artist ? ' - ' + t.artist : '')).join('\n') }); toast(`Copied ${tracks.length} songs as text`);
  }
  function dedupe() {
    const tracks = listFor(); if (!tracks) return; const seen = new Set(), keep = [];
    for (const t of tracks) { const k = keyOf(t); if (!seen.has(k)) { seen.add(k); keep.push(t); } }
    const gone = tracks.length - keep.length; if (!gone) return toast('No duplicates');
    if (View.id === 'liked') D.liked = keep; else D.playlists.find((p) => p.id === View.id).tracks = keep;
    save(); render.all(); toast(`Removed ${gone} duplicate${gone === 1 ? '' : 's'}`);
  }
  const _tools = window.cTools;
  window.cTools = (c) => {
    const base = _tools ? _tools(c) : '';
    const mine = c && (c.id === 'liked' || D.playlists.some((p) => p.id === c.id));
    return base + (mine ? `<span class="ctools"><button class="btn ghost" data-p="export">Copy as text</button><button class="btn ghost" data-p="dedupe">Remove duplicates</button></span>` : '');
  };

  // ---------- Seek bar hover time, volume wheel ----------
  document.addEventListener('pointermove', (e) => {
    const s = e.target.closest && e.target.closest('#seek'); if (!s || !S.duration || S.ad) return;
    const b = s.getBoundingClientRect(); s.title = clock(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * S.duration);
  });
  document.addEventListener('wheel', (e) => {
    const v = e.target.closest && e.target.closest('#vol, #volicon'); if (!v) return; e.preventDefault();
    setVolume(S.volume + (e.deltaY < 0 ? 0.05 : -0.05));
  }, { passive: false });

  // ---------- Quietly ahead of you ----------
  // Two songs ahead are found while this one plays, and the next cover is fetched, so Next is instant.
  const warmed = new Set();
  const _pre = window.prefetchNext;
  window.prefetchNext = async function () {
    if (!S.live || S.finding || S.ad) return;
    for (const off of [1, 2]) {
      const n = Q.list[Q.index + off]; if (!n || isBlocked(n)) continue;
      const k = keyOf(n);
      if (n.art && !warmed.has(n.art)) { warmed.add(n.art); const im = new Image(); im.decoding = 'async'; im.src = n.art; if (warmed.size > 200) warmed.clear(); }
      if (!S.live || S.finding || S.ad) return;
      try { await videoFor(n, true); } catch {}
    }
  };

  // ---------- Tell macOS once, not on every redraw ----------
  const _now = link.now.bind(link); let lastNP = '';
  const nativeCall = Native.call.bind(Native);
  Native.call = (cmd, args) => {
    if (cmd === 'nowplaying') { const k = JSON.stringify(args); if (k === lastNP) return Promise.resolve(true); lastNP = k; }
    return nativeCall(cmd, args);
  };
  void _now; void _pre;
  render.side();
})();

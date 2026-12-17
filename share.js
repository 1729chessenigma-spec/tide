// Song links: every song gets its own link (not a room link) that shows as a card when pasted in Discord and similar apps,
// and opens Tide with a Play button when clicked. Adds Share to the now-playing panel and to every song's ⋯ menu.
(() => {
  const origin = location.origin;
  const slug = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'song';
  const songLink = (t) => `${origin}/s/${slug((t.artist || '') + ' ' + t.title)}?` + new URLSearchParams({ t: t.title, a: t.artist || '', ...(t.duration ? { d: String(Math.round(t.duration)) } : {}) });

  function copyLink(t) {
    const url = songLink(t);
    const done = () => toast('Song link copied');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => copy(url)); else copy(url);
  }
  async function shareSong(t) {
    if (!t || !t.title) return;
    if (navigator.share) {
      try { await navigator.share({ title: t.title, text: t.artist ? `${t.title} · ${t.artist}` : t.title, url: songLink(t) }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copyLink(t);
  }
  window.tideSongLink = songLink;

  // ---- in every song's ⋯ menu (replaces the older link that pointed at YouTube Music)
  const _items = window.moreSongItems;
  window.moreSongItems = (t) => {
    const rest = (_items ? _items(t) : []).filter((i) => i && i.label !== 'Copy song link');
    if (!t || !t.title) return rest;
    return [{ label: navigator.share ? 'Share song…' : 'Copy song link', run: () => shareSong(t) }, ...(navigator.share ? [{ label: 'Copy song link', run: () => copyLink(t) }] : []), ...rest];
  };

  // ---- a Share button beside the heart in the now-playing panel (the panel redraws itself, so put it back each time)
  const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  function addButton() {
    const row = document.querySelector('#panel .np-title');
    if (!row || row.querySelector('.share-btn')) return;
    const like = row.querySelector('[data-act="like-cur"]');
    const b = document.createElement('button'); b.className = 'icon-btn share-btn'; b.dataset.share = 'cur'; b.title = 'Share song'; b.setAttribute('aria-label', 'Share song'); b.style.marginTop = '22px'; b.innerHTML = ICON;
    row.insertBefore(b, like || null);
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-share="cur"]'); if (b) { e.preventDefault(); shareSong(S.cur); } });
  let raf = 0; const panel = document.getElementById('panel');
  if (panel) { new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(addButton); }).observe(panel, { childList: true }); addButton(); }

  // ---- the address bar always shows the song that is playing, so any song can be copied, bookmarked or reloaded
  let lastKey = '', initKey = null;
  const baseTitle = document.title;
  function follow() {
    const t = typeof S !== 'undefined' && S ? S.cur : null;
    if (initKey === null) { initKey = t && t.title ? (t.artist || '') + '|' + t.title : ''; return; }   // the song restored from last time: don't overwrite a shared link with it
    if (!t || !t.title) return;
    const k = (t.artist || '') + '|' + t.title; if (k === lastKey) return;
    if (k === initKey && !S.playing) return;
    lastKey = k;
    try { history.replaceState({ tideSong: 1 }, '', songLink(t).slice(origin.length) + location.hash); } catch {}
    document.title = t.title + (t.artist ? ' · ' + t.artist : '') + ' | Tide';
    const m = document.querySelector('link[rel=canonical]'); if (m) m.href = songLink(t);
  }
  setInterval(follow, 500);

  // ---- arriving from a song link (/s/<artist-song>?t=..&a=..  or the older /?song=..): ask once, then play (browsers only start sound after a tap)
  function arrive() {
    const q = new URLSearchParams(location.search), onSong = /^\/s\//.test(location.pathname);
    const title = ((onSong ? q.get('t') : q.get('song')) || '').slice(0, 200); if (!title) return;
    const by = ((onSong ? q.get('a') : q.get('by')) || '').slice(0, 200), len = +(onSong ? q.get('d') : q.get('len')) || 0;
    if (initKey === null) initKey = '';
    if (onSong) { lastKey = by + '|' + title; document.title = title + (by ? ' · ' + by : '') + ' | Tide'; }   // keep this address while the card is open
    else history.replaceState(null, '', location.pathname + location.hash);
    let trk = { title, artist: by, album: '', art: '', duration: len, videoId: '' };
    const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
    Modal.open({
      className: 'room-card-wrap',
      render: () => `<div class="room-card song-card">${trk.art ? `<img class="sc-art" src="${esc(trk.art)}" alt="">` : '<div class="sc-art"></div>'}
        <div class="sc-meta"><h2>${esc(trk.title)}</h2><p>${esc([trk.artist, trk.album].filter(Boolean).join(' · '))}</p></div>
        <div class="row"><button class="btn ghost" data-a="no">Not now</button><button class="btn" data-a="play" autofocus>Play</button></div></div>`,
      acts: { no: () => Modal.close(), play: () => { Modal.close(); playList([trk], 0, null, { shuffle: false }); } },
    });
    // fill in the cover and album from the catalogue while the card is showing
    fetch('/api/search?q=' + encodeURIComponent((by + ' ' + title).trim())).then((r) => (r.ok ? r.json() : [])).then((list) => {
      const m = (list || []).find((x) => norm(x.title) === norm(title) && (!by || norm(x.artist).includes(norm(by)) || norm(by).includes(norm(x.artist)))) || (list || []).find((x) => norm(x.title) === norm(title));
      if (!m) return; trk = { ...m, duration: m.duration || len, videoId: '' };
      if (Modal.el && Modal.el.querySelector('.song-card')) Modal.render();
    }).catch(() => {});
  }
  if (document.readyState === 'complete') setTimeout(arrive, 400); else window.addEventListener('load', () => setTimeout(arrive, 400));
})();

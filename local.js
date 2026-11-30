// Tide uploads and offline mode: add your own music files (drag them in, or use the + Upload buttons). They live on this
// computer, show up in search and your library, and play without internet. When the Wi-Fi drops, Tide switches to offline
// mode: it lines your uploads up after the current song and searches only them.
(() => {
  // ---------- Storage: the files themselves go in the browser's own database; the song details live in your library ----------
  const DB = 'tide-files', ST = 'files';
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); }; }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(ST, mode); const q = fn(t.objectStore(ST)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  const putBlob = (id, blob) => tx('readwrite', (s) => s.put(blob, id)), getBlob = (id) => tx('readonly', (s) => s.get(id)), delBlob = (id) => tx('readwrite', (s) => s.delete(id));
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (_) {}

  const PLAYLIST = () => (D.playlists || []).find((p) => p.id === 'uploads');
  const ensure = () => { let p = PLAYLIST(); if (!p) { p = { id: 'uploads', name: 'Your uploads', art: '', about: 'Music you added from this computer. It plays without internet.', tracks: [] }; D.playlists.unshift(p); } return p; };
  const uploads = () => { const p = PLAYLIST(); return p ? p.tracks.filter((t) => t && t.local) : []; };
  const AUDIO = /\.(mp3|m4a|m4b|aac|flac|wav|ogg|oga|opus|weba|aif|aiff|caf)$/i;

  // ---------- Reading a file's details ----------
  const tags = (file) => new Promise((res) => {
    if (!window.jsmediatags) return res({});
    const to = setTimeout(() => res({}), 4000);
    try { jsmediatags.read(file, { onSuccess: (d) => { clearTimeout(to); res((d && d.tags) || {}); }, onError: () => { clearTimeout(to); res({}); } }); } catch (_) { clearTimeout(to); res({}); }
  });
  const duration = (file) => new Promise((res) => {
    const a = new Audio(), u = URL.createObjectURL(file); let done = false;
    const end = (v) => { if (done) return; done = true; URL.revokeObjectURL(u); res(v); };
    a.preload = 'metadata'; a.onloadedmetadata = () => end(isFinite(a.duration) ? Math.round(a.duration) : 0); a.onerror = () => end(0); setTimeout(() => end(0), 6000); a.src = u;
  });
  const cover = (pic) => new Promise((res) => {
    try {
      if (!pic || !pic.data) return res('');
      const blob = new Blob([new Uint8Array(pic.data)], { type: pic.format || 'image/jpeg' }), u = URL.createObjectURL(blob), im = new Image();
      im.onload = () => { try { const n = Math.min(1, 360 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * n)); c.height = Math.max(1, Math.round(im.height * n)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.82)); } catch (_) { res(''); } URL.revokeObjectURL(u); };
      im.onerror = () => { URL.revokeObjectURL(u); res(''); }; im.src = u;
    } catch (_) { res(''); }
  });
  const fromName = (name) => {
    let s = name.replace(AUDIO, '').replace(/[_]+/g, ' ').replace(/^\s*\d{1,3}[\s.\-_)]+/, '').trim();
    const m = s.split(/\s+[-–—]\s+/); return m.length >= 2 ? { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() } : { artist: '', title: s };
  };

  // ---------- Adding files ----------
  let importing = false;
  async function importFiles(list) {
    const files = [...(list || [])].filter((f) => /^audio\//.test(f.type) || AUDIO.test(f.name));
    if (!files.length) { toast('No music files in that'); return; }
    if (importing) { toast('Still adding the last ones…'); return; }
    importing = true;
    const p = ensure(); let added = 0, dupes = 0, failed = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i], sig = f.name + '|' + f.size;
        if (p.tracks.some((t) => t.sig === sig)) { dupes++; continue; }
        if (files.length > 1) toast(`Adding ${i + 1} of ${files.length}…`);
        try {
          const [tg, dur] = await Promise.all([tags(f), duration(f)]);
          const nm = fromName(f.name), id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          await putBlob(id, f);
          const art = await cover(tg.picture);
          p.tracks.push({ title: String(tg.title || nm.title || f.name).trim(), artist: String(tg.artist || nm.artist || 'Unknown artist').trim(), album: String(tg.album || '').trim(), art, duration: dur, year: tg.year ? String(tg.year).slice(0, 4) : '', videoId: 'local:' + id, local: id, sig, added: Date.now() });
          added++;
        } catch (e) { failed++; try { dbg('upload failed', { name: f.name, e: String(e && e.message || e) }); } catch (_) {} }
      }
    } finally { importing = false; }
    save(); try { render.side(); if (View.page === 'collection' && View.id === 'uploads') render.page(); } catch (_) {}
    toast(added ? `Added ${added} song${added === 1 ? '' : 's'} to Your uploads${dupes ? ` (${dupes} already there)` : ''}${failed ? `, ${failed} couldn’t be read` : ''}` : dupes ? 'Those are already in Your uploads' : 'Couldn’t read those files');
    if (added && View.id !== 'uploads') go('collection', 'uploads');
  }
  async function removeUpload(id) {
    const p = PLAYLIST(); if (!p) return;
    const t = p.tracks.find((x) => x.local === id); if (!t) return;
    p.tracks = p.tracks.filter((x) => x.local !== id);
    if (Local.cur === id) { if (Q.index < Q.list.length - 1) next(true); else stopLocal(); }
    Q.list = Q.list.filter((x, i) => !(x && x.local === id) || i === Q.index);
    try { await delBlob(id); } catch (_) {}
    save(); render.side(); render.page(); render.panel(); toast(`Removed “${t.title}” from Your uploads`);
  }

  // ---------- Playing a file ----------
  const a = new Audio(); a.preload = 'auto';
  const Local = { cur: '', url: '', rate: 1, offline: false, force: false };
  window.__tideLocal = Local;
  const prev = Native.call;
  const real = (n, x) => prev.call(Native, n, x);
  function stopLocal() { if (!Local.cur) return; try { a.pause(); a.removeAttribute('src'); a.load(); } catch (_) {} Local.cur = ''; if (Local.url) { URL.revokeObjectURL(Local.url); Local.url = ''; } }
  async function playLocal(id) {
    const blob = await getBlob(id).catch(() => null);
    if (!blob) { toast('That file is missing. Add it to Tide again'); if (Q.index < Q.list.length - 1) next(true); return; }
    try { real('pause'); } catch (_) {}
    if (Local.url) URL.revokeObjectURL(Local.url);
    Local.cur = id; Local.url = URL.createObjectURL(blob);
    a.src = Local.url; a.volume = Math.max(0, Math.min(1, S.volume == null ? 1 : S.volume)); a.playbackRate = Local.rate || 1;
    try { await a.play(); } catch (e) { dbg('local play failed', { e: String(e && e.message || e) }); if (!a.paused) return; toast('Couldn’t play that file'); }
  }
  Native.call = function (name, args) {
    args = args || {};
    if (name === 'play') {
      const v = String(args.videoId || '');
      if (v.startsWith('local:')) { const id = v.slice(6); if (Local.cur === id && !a.paused && !args.reload) return Promise.resolve(true); playLocal(id); return Promise.resolve(true); }
      stopLocal(); return prev.apply(this, arguments);
    }
    if (name === 'radio' && String(args.videoId || '').startsWith('local:')) return Promise.resolve([]);
    if (name === 'rate') { Local.rate = +args.v || 1; if (Local.cur) a.playbackRate = Local.rate; return prev.apply(this, arguments); }
    if (Local.cur) {
      if (name === 'toggle') { if (a.paused) a.play().catch(() => {}); else a.pause(); return Promise.resolve(true); }
      if (name === 'resume') { a.play().catch(() => {}); return Promise.resolve(true); }
      if (name === 'pause') { a.pause(); return Promise.resolve(true); }
      if (name === 'seek') { try { a.currentTime = Math.max(0, +args.t || 0); } catch (_) {} return Promise.resolve(true); }
      if (name === 'volume') { a.volume = Math.max(0, Math.min(1, +args.v)); return prev.apply(this, arguments); }
      if (name === 'ytnext' || name === 'ytprev') return Promise.resolve(false);
    }
    return prev.apply(this, arguments);
  };
  const mine = () => Local.cur && String(S.expected || '') === 'local:' + Local.cur;
  a.addEventListener('playing', () => { if (!mine()) return; S.live = true; S.finding = false; S.playing = true; S.ad = false; S.playingVideo = S.expected; S.stamp = Date.now(); S.position = a.currentTime || 0; if (isFinite(a.duration) && a.duration > 0) S.duration = Math.round(a.duration); document.querySelectorAll('.opening').forEach((x) => x.classList.remove('opening')); render.play(); render.bar(); markRows(); });
  a.addEventListener('pause', () => { if (!mine() || a.ended) return; S.position = a.currentTime || 0; S.stamp = Date.now(); S.playing = false; render.play(); render.bar(); });
  a.addEventListener('timeupdate', () => { if (!mine()) return; S.position = a.currentTime || 0; S.stamp = Date.now(); if (isFinite(a.duration) && a.duration > 0) S.duration = Math.round(a.duration); });
  a.addEventListener('ended', () => { if (!mine()) return; dbg('ended', { local: Local.cur }); next(true); });
  a.addEventListener('error', () => { if (!Local.cur || !a.src) return; toast('Couldn’t play that file'); if (Q.index < Q.list.length - 1) next(true); });

  // ---------- Offline mode ----------
  const css = document.createElement('style');
  css.textContent = `#offbar[hidden]{display:none!important}#offbar{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:60;display:flex;gap:10px;align-items:center;padding:7px 8px 7px 14px;border-radius:999px;background:var(--raise-2,#262626);border:1px solid var(--line-2,#333);box-shadow:0 10px 30px rgba(0,0,0,.45);font-size:12.5px;color:var(--text,#fff);animation:tideRise2 .22s cubic-bezier(.2,.9,.25,1) both}
#offbar b{font-weight:600}#offbar .dot{width:7px;height:7px;border-radius:50%;background:#e0a15a}#offbar button{border:0;border-radius:999px;padding:5px 11px;font:inherit;cursor:pointer;background:var(--acc,#e9d5b5);color:#17120d}#offbar button.g{background:transparent;color:var(--dim,#aaa);border:1px solid var(--line-2,#333)}
#dropzone{position:fixed;inset:12px;z-index:80;display:none;align-items:center;justify-content:center;border:2px dashed var(--acc,#e9d5b5);border-radius:22px;background:color-mix(in srgb,var(--acc,#e9d5b5) 12%,rgba(10,10,10,.82));font-family:var(--serif,serif);font-size:30px;pointer-events:none}
body.dropping #dropzone{display:flex}.up-btn{border:0;background:transparent;color:inherit;cursor:pointer;opacity:.7;padding:2px 4px}.up-btn:hover{opacity:1}`;
  document.head.appendChild(css);
  const dz = document.createElement('div'); dz.id = 'dropzone'; dz.textContent = 'Drop music to add it to Tide'; document.body.appendChild(dz);
  const bar = document.createElement('div'); bar.id = 'offbar'; bar.hidden = true; document.body.appendChild(bar);
  const paintBar = () => {
    bar.hidden = !Local.offline; if (!Local.offline) return;
    const n = uploads().length;
    bar.innerHTML = `<span class="dot"></span><span><b>Offline</b> · ${n ? `${n} upload${n === 1 ? '' : 's'} ready` : 'no uploads yet'}</span>` + (n ? '<button data-up="offplay">Play</button><button class="g" data-up="offshuffle">Shuffle</button>' : '<button data-up="pick">Upload music</button>') + (Local.force ? '<button class="g" data-up="online">Go online</button>' : '');
  };
  const mixUp = (l) => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  function playUploads(shuffle) { const l = uploads(); if (!l.length) { toast('Upload some music first'); return; } playList(shuffle ? mixUp(l) : l, 0, { id: 'uploads', name: 'Your uploads' }, { shuffle: false }); }
  function cue() {
    const l = uploads();
    if (!l.length) { toast('You’re offline. Upload music to play it without internet'); return; }
    const cur = S.cur && S.cur.local ? S.cur : null;
    const rest = mixUp(l.filter((t) => !cur || t.local !== cur.local));
    if (S.cur && Q.list.length) { Q.list = [...Q.list.slice(0, Q.index + 1), ...rest]; Q.origin = { id: 'uploads', name: 'Your uploads' }; render.panel(); render.bar(); toast(`You’re offline. ${l.length} upload${l.length === 1 ? ' is' : 's are'} lined up next`); }
    else toast('You’re offline. Press Play on the bar to start your uploads');
  }
  function sync() {
    const off = !!Local.force || navigator.onLine === false;
    if (off === Local.offline) return;
    Local.offline = off; document.body.classList.toggle('offline', off); paintBar();
    if (off) cue(); else toast('Back online');
    try { if (View.page === 'search') render.page(); } catch (_) {}
  }
  window.addEventListener('offline', sync); window.addEventListener('online', sync);
  setTimeout(sync, 1500); setInterval(sync, 5000);
  // In offline mode a song that needs the internet is passed over for the next upload.
  const _start = start;
  start = function (again) {
    const t = Q.list[Q.index];
    if (Local.offline && t && !t.local) {
      const n = Q.list.findIndex((x, i) => i > Q.index && x && x.local);
      if (n >= 0) { Q.index = n; return _start(again); }
      toast('You’re offline. That song needs internet'); return Promise.resolve();
    }
    return _start(again);
  };
  // Search: your uploads answer first, and offline they are all there is.
  const repaint = () => { if (View.page !== 'search') return; const box = $('#q'), had = box && document.activeElement === box, v = box ? box.value : '', pos = box ? box.selectionStart : 0; render.page(); const b = $('#q'); if (b && had) { b.value = v; b.focus(); try { b.setSelectionRange(pos, pos); } catch (_) {} } };
  const _rs = runSearch;
  runSearch = function (q, ...rest) {
    if (!Local.offline) return _rs(q, ...rest);
    View.query = String(q || '').trim(); View.results = View.query ? [] : null; View.searching = false; repaint(); return Promise.resolve();
  };
  const matchUploads = (q) => { const w = low(q).split(/\s+/).filter(Boolean); if (!w.length) return []; return uploads().filter((t) => { const h = low(t.title + ' ' + t.artist + ' ' + (t.album || '')); return w.every((x) => h.includes(x)); }).slice(0, 12); };
  const UPLOAD_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>';
  const _search = PAGES.search;
  PAGES.search = function (...args) {
    let html = _search.apply(this, args);
    try {
      const q = View.query || '', m = matchUploads(q);
      lists.up = m;
      let extra = '';
      if (m.length) extra = `<section class="shelf"><div class="shelf-head"><h2>Your uploads</h2></div>${trackRows(m, 'up')}</section>`;
      else if (!q) extra = `<section class="shelf"><div class="shelf-head"><h2>Your uploads</h2></div><div class="welcome"><div><h3>${uploads().length ? uploads().length + ' songs on this computer.' : 'Add your own music.'}</h3><p>Files you upload show up in search and play without internet. Drag them anywhere in Tide, or pick them.</p></div><button class="btn" data-up="pick">Upload music</button></div></section>`;
      if (Local.offline && q) html = html.replace(/<div class="empty">Nothing found for[^<]*<\/div>/, `<div class="empty">Offline: only your uploads can be searched.${m.length ? '' : ' None match “' + esc(q) + '”.'}</div>`);
      html = html.replace('</label>', '</label>' + extra);
    } catch (_) {}
    return html;
  };
  // ---------- Buttons, picking and dropping ----------
  const input = document.createElement('input'); input.type = 'file'; input.multiple = true; input.accept = 'audio/*,.mp3,.m4a,.aac,.flac,.wav,.ogg,.opus,.aiff'; input.style.display = 'none'; document.body.appendChild(input);
  input.addEventListener('change', () => { const f = [...input.files]; input.value = ''; importFiles(f); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-up]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const k = b.dataset.up;
    if (k === 'pick') input.click(); else if (k === 'offplay') playUploads(false); else if (k === 'offshuffle') playUploads(true);
    else if (k === 'online') { Local.force = false; sync(); } else if (k === 'goffline') { Local.force = true; sync(); } else if (k === 'open') go('collection', 'uploads');
  }, true);
  let depth = 0; const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  document.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; depth++; document.body.classList.add('dropping'); });
  document.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) document.body.classList.remove('dropping'); });
  document.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  document.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; document.body.classList.remove('dropping'); importFiles(e.dataTransfer.files); }, true);
  // The Uploads page's own button, and a Settings section.
  const _coll = PAGES.collection;
  PAGES.collection = function (...x) {
    const html = _coll.apply(this, x);
    return View.id === 'uploads' ? html.replace('<div class="actions">', '<div class="actions"><button class="btn small" data-up="pick">Add music files</button>').replace(/<button[^>]*data-act="(rename|delete)-playlist"[^>]*>[^<]*<\/button>/g, '') : html;
  };
  const _set = PAGES.settings;
  PAGES.settings = function (...x) {
    const html = _set.apply(this, x), n = uploads().length;
    const sec = `<section><div><h3>Your uploads</h3><p>${n ? n + ' song' + (n === 1 ? '' : 's') + ' on this computer. ' : ''}Music you add plays without internet and shows up in search. When the Wi-Fi drops, Tide switches to offline mode by itself and lines these up.</p></div><span style="display:flex;gap:8px"><button class="btn ghost small" data-up="pick">Add music files</button>${n ? '<button class="btn ghost small" data-up="open">Open</button>' : ''}<button class="btn ghost small" data-up="${Local.force ? 'online' : 'goffline'}">${Local.force ? 'Go online' : 'Try offline mode'}</button></span></section>`;
    return html.replace('<section class="wide" id="keys">', sec + '<section class="wide" id="keys">');
  };
  // Removing an upload, from a song's menu.
  if (typeof moreSongItems === 'function') {
    const _m = moreSongItems;
    moreSongItems = function (t) { const r = (_m(t) || []).slice(); if (t && t.local) r.push({ label: 'Remove from Your uploads', danger: true, run: () => removeUpload(t.local) }); return r; };
  }
  window.__tideUploads = { importFiles, uploads, removeUpload, playUploads };
})();

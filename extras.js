// Tide extras: focus view, sleep timer, stats, command palette, backup, small comforts and motion.
// Loaded after app.js and sound.js; it only adds to what is there.
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    moon: svg('<path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z"/>'),
    focus: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    stats: svg('<path d="M5 20V11M12 20V4M19 20v-6"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  };
  const nowKey = () => (S.cur ? keyOf(S.cur) : '');

  // ---------- Sleep timer ----------
  const Sleep = {
    at: 0, eosKey: '', fading: 0,
    active() { return !!(this.at || this.eosKey); },
    set(min) { this.eosKey = ''; this.at = Date.now() + min * 60000; toast(`Music stops in ${min} minutes`); this.paint(); },
    endOfSong() { if (!S.cur) return toast('Nothing is playing'); this.at = 0; this.eosKey = nowKey(); toast('Music stops when this song ends'); this.paint(); },
    off(quiet) { this.at = 0; this.eosKey = ''; if (!quiet) toast('Sleep timer off'); this.paint(); },
    label() { if (this.eosKey) return 'Stops after this song'; if (!this.at) return 'Sleep timer'; const m = Math.ceil((this.at - Date.now()) / 60000); return `Stops in ${m} min`; },
    paint() { const b = $('[data-act="sleep"]'); if (!b) return; b.classList.toggle('on', this.active()); b.title = this.label() + ' (S)'; },
    tick() {
      if (this.eosKey && nowKey() !== this.eosKey) { this.off(true); if (S.playing) toggle(); toast('Sleep timer: paused'); return; }
      if (this.at && Date.now() >= this.at) { this.at = 0; this.fade(); }
      else if (this.at) this.paint();
    },
    fade() {
      if (this.fading) return;
      const v0 = S.volume; let n = 12; toast('Sleep timer: fading out');
      this.fading = setInterval(() => {
        n--; Native.call('volume', { v: Math.max(0, v0 * n / 12) });
        if (n <= 0) { clearInterval(this.fading); this.fading = 0; if (S.playing) toggle(); setTimeout(() => Native.call('volume', { v: v0 }), 700); this.paint(); }
      }, 400);
    },
    menu() {
      const mins = [10, 20, 30, 45, 60, 90];
      Modal.open({ className: 'sleepm', render: () => `<div class="ts"><h2>Sleep timer</h2><p class="muted">${this.active() ? esc(this.label()) + '.' : 'Music fades out and pauses on its own.'}</p>
          <div class="chips big">${mins.map((m) => `<button class="chip" data-a="m${m}">${m} min</button>`).join('')}<button class="chip" data-a="eos">End of this song</button></div>
          ${this.active() ? '<div class="ts-foot"><span></span><button class="btn ghost small" data-a="off">Turn off</button></div>' : ''}</div>`,
        acts: Object.assign({ x: () => Modal.close(), eos: () => { Modal.close(); this.endOfSong(); }, off: () => { Modal.close(); this.off(); } }, ...mins.map((m) => ({ ['m' + m]: () => { Modal.close(); this.set(m); } }))) });
    },
  };
  setInterval(() => Sleep.tick(), 1000);

  // ---------- Focus view: the song, large, with its lyrics ----------
  const Focus = {
    el: null, sig: '', line: -2,
    sigNow() { const t = S.cur; return t ? [keyOf(t), lyrics.state, lyrics.lines.length, S.playing, isLiked(t), S.ad, window.__tideTranslate && window.__tideTranslate.has() ? 'tr' : ''].join('|') : ''; },
    open() {
      if (this.el) return;
      if (!S.cur) return toast('Play something first');
      const el = document.createElement('div'); el.className = 'focus'; el.id = 'focus'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Focus view');
      document.body.appendChild(el); this.el = el;
      el.addEventListener('click', (e) => {
        const a = e.target.closest('[data-f]'); if (!a) return;
        const k = a.dataset.f;
        if (k === 'x') this.close(); else if (k === 'toggle') toggle(); else if (k === 'next') next(); else if (k === 'prev') prev();
        else if (k === 'like') { like(S.cur); render.panel(); burst(a); }
        else if (k === 'line') seek(Math.max(0, lyrics.at ? lyrics.at(+a.dataset.t) : +a.dataset.t + (lyrics.offset || 0)));
        else if (k === 'seek' && S.duration && !S.ad) { const b = a.getBoundingClientRect(); seek(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * S.duration); }
        this.tick();
      });
      this.draw(); requestAnimationFrame(() => el.classList.add('in'));
    },
    close() { const el = this.el; if (!el) return; this.el = null; el.classList.remove('in'); setTimeout(() => el.remove(), 280); },
    toggle() { this.el ? this.close() : this.open(); },
    draw() {
      const el = this.el, t = S.cur; if (!el) return; if (!t) return this.close();
      this.sig = this.sigNow(); this.line = -2;
      const TL = (window.__tideTranslate && window.__tideTranslate.lines()) || [], sm = (i) => (TL[i] ? `<small class="tr">${esc(TL[i])}</small>` : '');
      const ly = lyrics.state === 'synced' ? lyrics.lines.map((l, i) => `<p data-f="line" data-t="${l.t}" data-l="${i}">${esc(l.text) || '♪'}${sm(i)}</p>`).join('')
        : lyrics.state === 'plain' ? lyrics.plain.split('\n').map((l, i) => `<p class="plain">${esc(l) || '&nbsp;'}${sm(i)}</p>`).join('')
        : `<p class="none">${S.ad ? 'Back after the ad.' : lyrics.state === 'loading' ? 'Finding lyrics…' : lyrics.state === 'instrumental' ? '♪ Instrumental' : 'No lyrics found for this song.'}</p>`;
      const nx = Q.list[Q.index + 1] || S.ytmUp[0];
      el.innerHTML = `<div class="f-bg"${t.art && !S.ad ? ` style="background-image:url('${esc(t.art)}')"` : ''}></div>
        <button class="f-x" data-f="x" aria-label="Close focus view" title="Close (Esc)">${icon('close')}</button>
        <div class="f-side"><div class="f-cover">${cover(S.ad ? '' : t.art, { label: t.title })}</div>
          <div class="f-words"><b>${S.ad ? 'Ad playing' : esc(t.title)}</b><span>${S.ad ? 'YouTube Music' : esc(t.artist || '')}</span></div>
          <div class="f-prog"><span id="f-pos"></span><div class="f-track" data-f="seek"><i id="f-fill"></i></div><span id="f-dur"></span></div>
          <div class="f-ctl"><button class="icon-btn${isLiked(t) ? ' on' : ''}" data-f="like" aria-label="Like">${icon('heart', isLiked(t))}</button><button class="icon-btn" data-f="prev" aria-label="Previous">${icon('prev')}</button><button class="pb-play" data-f="toggle" aria-label="${S.playing ? 'Pause' : 'Play'}">${icon(S.playing ? 'pause' : 'play')}</button><button class="icon-btn" data-f="next" aria-label="Next">${icon('next')}</button><button class="icon-btn${Sleep.active() ? ' on' : ''}" data-act="sleep" aria-label="Sleep timer">${I.moon}</button></div>
          ${nx ? `<div class="f-next"><small>UP NEXT</small> ${esc(nx.title)} <span>· ${esc(nx.artist || '')}</span></div>` : ''}</div>
        <div class="f-lyr${lyrics.state === 'synced' ? '' : ' still'}" id="f-lyr">${ly}</div>`;
      this.follow(true);
    },
    follow(jump) {
      const el = this.el; if (!el) return;
      const pos = posNow(), f = $('#f-fill', el);
      if (f) f.style.width = (S.duration && !S.ad ? Math.min(100, pos / S.duration * 100) : 0) + '%';
      const a = $('#f-pos', el), b = $('#f-dur', el); if (a) a.textContent = S.ad ? '' : clock(pos); if (b) b.textContent = S.ad ? '' : clock(S.duration);
      if (lyrics.state !== 'synced') return;
      const lp = lyrics.pos ? lyrics.pos() : pos + 0.25; let n = -1; for (let i = 0; i < lyrics.lines.length; i++) { if (lyrics.lines[i].t <= lp) n = i; else break; }
      if (n === this.line && !jump) return; this.line = n;
      $$('#f-lyr p', el).forEach((x, i) => { x.classList.toggle('on', i === n); x.classList.toggle('past', i < n); });
      const cur = $(`#f-lyr p[data-l="${Math.max(0, n)}"]`, el), box = $('#f-lyr', el);
      if (cur && box) box.scrollTo({ top: cur.offsetTop - box.clientHeight * 0.36, behavior: jump ? 'auto' : 'smooth' });
    },
    tick() { if (!this.el) return; if (!S.cur) return this.close(); if (this.sigNow() !== this.sig) this.draw(); else this.follow(false); },
  };
  setInterval(() => Focus.tick(), 250);

  // ---------- Your stats ----------
  const hrs = (s) => (s >= 3600 ? (s / 3600).toFixed(s >= 36000 ? 0 : 1) + ' h' : Math.round(s / 60) + ' min');
  function statsHtml() {
    const h = (D.history || []).filter((x) => x && x.t && !isBlocked(x.t)), now = Date.now();
    const span = View.statSpan || 'all', since = span === 'week' ? now - 7 * 864e5 : span === 'month' ? now - 30 * 864e5 : 0;
    const set = h.filter((x) => x.at >= since);
    const secs = set.reduce((n, x) => n + (+x.t.duration || 210), 0);
    const songs = new Map(), artists = new Map(), hours = new Array(24).fill(0), days = new Array(7).fill(0), daysSeen = new Set();
    for (const x of set) {
      const k = keyOf(x.t), c = songs.get(k) || { t: x.t, n: 0 }; c.n++; songs.set(k, c);
      const a = lead(x.t.artist); if (a) { const d = artists.get(low(a)) || { name: a, n: 0 }; d.n++; artists.set(low(a), d); }
      const d = new Date(x.at); hours[d.getHours()]++; days[(d.getDay() + 6) % 7]++; daysSeen.add(d.toDateString());
    }
    let streak = 0; for (let d = new Date(); h.some((x) => new Date(x.at).toDateString() === d.toDateString()); d.setDate(d.getDate() - 1)) streak++;
    const best = (m, n) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, n);
    const ta = best(artists, 8), ts = best(songs, 8), hp = Math.max(1, ...hours), dp = Math.max(1, ...days);
    lists.stat = ts.map((c) => c.t);
    const peakHour = hours.indexOf(Math.max(...hours));
    const when = set.length ? (peakHour < 5 ? 'a night owl' : peakHour < 12 ? 'a morning listener' : peakHour < 17 ? 'an afternoon listener' : peakHour < 22 ? 'an evening listener' : 'a late-night listener') : '';
    const tab = (id, name) => `<button class="chip${span === id ? ' on' : ''}" data-x="span" data-id="${id}">${name}</button>`;
    const none = '<p class="muted">Play some music and this fills in.</p>';
    return `<div class="chips">${tab('week', 'Last 7 days')}${tab('month', 'Last 30 days')}${tab('all', 'All time')}</div>
      <div class="st-cards">
        <div class="st-card"><small>Time listening</small><b>${hrs(secs)}</b><span>${set.length} ${set.length === 1 ? 'play' : 'plays'}</span></div>
        <div class="st-card"><small>Songs</small><b>${songs.size}</b><span>by ${artists.size} ${artists.size === 1 ? 'artist' : 'artists'}</span></div>
        <div class="st-card"><small>Days with music</small><b>${daysSeen.size}</b><span>${streak > 1 ? streak + '-day streak going' : streak === 1 ? 'including today' : 'none today yet'}</span></div>
        <div class="st-card"><small>Liked songs</small><b>${D.liked.length}</b><span>${D.playlists.length} ${D.playlists.length === 1 ? 'playlist' : 'playlists'}</span></div>
      </div>
      <div class="st-grid">
        <div class="st-box"><h3>Top artists</h3>${ta.length ? ta.map((a, i) => `<button class="st-row" data-open="artist:${esc(a.name)}"><i>${i + 1}</i><b>${esc(a.name)}</b><span class="st-bar"><u style="width:${a.n / ta[0].n * 100}%"></u></span><em>${a.n}</em></button>`).join('') : none}</div>
        <div class="st-box"><h3>Top songs</h3>${ts.length ? ts.map((c, i) => `<button class="st-row" data-list="stat" data-song="${i}"><i>${i + 1}</i><b>${esc(c.t.title)}<small>${esc(c.t.artist)}</small></b><span class="st-bar"><u style="width:${c.n / ts[0].n * 100}%"></u></span><em>${c.n}</em></button>`).join('') : none}</div>
      </div>
      <div class="st-box"><h3>When you listen${when ? ` <small>You are ${when}.</small>` : ''}</h3>
        <div class="st-hours">${hours.map((n, i) => `<span title="${i}:00 · ${n} ${n === 1 ? 'play' : 'plays'}"><u style="height:${n ? Math.max(6, n / hp * 100) : 2}%"></u><i>${i % 3 === 0 ? (i % 12 || 12) + (i < 12 ? 'a' : 'p') : ''}</i></span>`).join('')}</div>
        <div class="st-days">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => `<span title="${days[i]} plays"><u style="height:${days[i] ? Math.max(6, days[i] / dp * 100) : 2}%"></u><i>${d}</i></span>`).join('')}</div></div>`;
  }
  PAGES.stats = () => { lists = {}; return `<div class="page"><div class="hero-wash"></div>${topBar()}<div class="statpage"><h1 class="greet" style="position:relative">Your stats<em>.</em></h1>${statsHtml()}</div></div>`; };

  // ---------- Backup ----------
  const dump = () => JSON.stringify({ tide: 1, at: new Date().toISOString(), data: D });
  const Backup = {
    copy() { const s = dump(); (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(() => toast('Backup copied. Paste it somewhere safe'), () => { try { copy(s); } catch (_) { toast('Could not copy'); } }); },
    file() { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([dump()], { type: 'application/json' })); a.download = 'tide-backup-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove(); toast('Backup saved'); } catch (_) { this.copy(); } },
    read(text) {
      let j; try { j = JSON.parse(text); } catch (_) { return toast('That is not a Tide backup'); }
      const d = j && j.tide && j.data; if (!d || !d.settings || !Array.isArray(d.liked)) return toast('That is not a Tide backup');
      for (const k of Object.keys(d)) D[k] = d[k];
      save(); Modal.close(); applyTheme(); if (typeof paintBackdrop === 'function') paintBackdrop(); applyFeel(); render.all(); toast('Backup restored');
    },
    restore() {
      Modal.open({ className: 'restore', render: () => `<div class="ts"><h2>Restore a backup</h2><p class="muted">Paste a Tide backup, or pick the file. It replaces your library, likes, history and settings on this computer.</p>
          <textarea id="rest" rows="6" placeholder="Paste the backup here"></textarea><input type="file" id="restfile" accept=".json,application/json" hidden>
          <div class="ts-foot"><button class="btn ghost small" data-a="pick">Choose a file…</button><button class="btn" data-a="go">Restore</button></div></div>`,
        acts: { x: () => Modal.close(), pick: () => $('#restfile').click(), go: () => this.read($('#rest').value) } });
      $('#restfile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) f.text().then((t) => this.read(t)); });
    },
  };

  // ---------- Command palette ----------
  const Pal = {
    el: null, sel: 0, items: [],
    commands() {
      const auto = D.settings.autoplay !== false;
      return [
        ['Home', () => go('home')], ['Search', () => { go('search'); setTimeout(() => $('#q')?.focus(), 60); }], ['Liked Songs', () => go('collection', 'liked')],
        ['Your stats', () => go('stats')], ['Settings', () => go('settings')], ['Focus view', () => Focus.open()], ['Sleep timer…', () => Sleep.menu()],
        ['Lyrics and now playing', () => act('lyrics')], ['Queue', () => act('queue')],
        [S.playing ? 'Pause' : 'Play', () => toggle()], ['Next song', () => next()], ['Previous song', () => prev()],
        [Q.shuffle ? 'Shuffle off' : 'Shuffle on', () => act('shuffle')],
        [auto ? 'Turn autoplay off' : 'Turn autoplay on', () => { D.settings.autoplay = !auto; save(); toast(auto ? 'Autoplay off: music stops when your queue ends' : 'Autoplay on'); }],
        S.cur ? ['Start radio from this song', () => { const t = S.cur; playList([t], 0, { id: 'radio', name: 'Radio' }, { shuffle: false }); }] : null,
        S.cur ? [isLiked(S.cur) ? 'Remove this song from Liked Songs' : 'Like this song', () => { like(S.cur); render.panel(); }] : null,
        ['New playlist', () => act('new-playlist')], ['Headphone test and equaliser', () => { go('settings'); setTimeout(() => $('.eqrow, .qline')?.scrollIntoView({ block: 'center' }), 90); }],
        ['Keyboard shortcuts', () => { go('settings'); setTimeout(() => $('#keys')?.scrollIntoView({ block: 'center' }), 90); }],
        ['Copy a backup', () => Backup.copy()], ['Save a backup file', () => Backup.file()], ['Restore a backup…', () => Backup.restore()],
        ...D.playlists.map((p) => ['Playlist: ' + p.name, () => go('collection', p.id)]),
        ...D.taste.artists.filter((a) => artistMode(a.name) !== 'block').slice(0, 30).map((a) => ['Artist: ' + a.name, () => go('collection', 'artist:' + a.name)]),
      ].filter(Boolean).map(([n, f]) => ({ n, f, k: /^(Playlist|Artist):/.test(n) ? 'Open' : 'Command' }));
    },
    open() {
      if (this.el) return this.close();
      const el = document.createElement('div'); el.className = 'pal-wrap';
      el.innerHTML = `<div class="pal" role="dialog" aria-label="Command palette"><div class="pal-in">${I.search}<input id="pal-q" placeholder="Type a command, a playlist or a song" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div><div class="pal-list" role="listbox"></div></div>`;
      document.body.appendChild(el); this.el = el; this.sel = 0; this.draw('');
      el.addEventListener('pointerdown', (e) => { if (e.target === el) this.close(); });
      el.addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (r) this.run(+r.dataset.i); });
      el.addEventListener('pointermove', (e) => { const r = e.target.closest('[data-i]'); if (r && +r.dataset.i !== this.sel) { this.sel = +r.dataset.i; this.mark(false); } });
      const q = $('#pal-q', el); q.focus();
      q.addEventListener('input', () => { this.sel = 0; this.draw(q.value); });
      q.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'ArrowDown') { e.preventDefault(); this.sel = (this.sel + 1) % Math.max(1, this.items.length); this.mark(true); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); this.sel = (this.sel - 1 + this.items.length) % Math.max(1, this.items.length); this.mark(true); }
        else if (e.key === 'Enter') { e.preventDefault(); this.run(this.sel); }
        else if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); this.close(); }
      });
    },
    close() { if (this.el) { this.el.remove(); this.el = null; } },
    draw(q) {
      q = q.trim(); const lq = q.toLowerCase(), words = lq.split(/\s+/).filter(Boolean);
      const hit = (s) => { s = s.toLowerCase(); return words.every((w) => s.includes(w)); };
      const items = this.commands().filter((c) => !words.length || hit(c.n));
      if (lq.length > 1) {
        let n = 0;
        for (const t of allKnown()) { if (isBlocked(t) || !hit(t.title + ' ' + t.artist)) continue; items.push({ n: t.title, sub: t.artist, k: 'Play', f: () => playList([t], 0, { id: 'radio', name: 'Radio' }, { shuffle: false }) }); if (++n >= 7) break; }
        items.push({ n: `Search YouTube Music for “${q}”`, k: 'Search', f: () => { go('search'); View.query = q; const b = $('#q'); if (b) b.value = q; runSearch(q); } });
      }
      this.items = items.slice(0, words.length ? 14 : 60);
      $('.pal-list', this.el).innerHTML = this.items.map((x, i) => `<button class="pal-row${i === this.sel ? ' on' : ''}" role="option" data-i="${i}"><span>${esc(x.n)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span><em>${x.k}</em></button>`).join('') || '<p class="muted pal-none">Nothing matches.</p>';
    },
    mark(scroll) { $$('.pal-row', this.el).forEach((r, i) => { r.classList.toggle('on', i === this.sel); if (scroll && i === this.sel) r.scrollIntoView({ block: 'nearest' }); }); },
    run(i) { const x = this.items[i]; this.close(); if (x) x.f(); },
  };

  // ---------- Motion and small comforts ----------
  const burst = (b) => { if (!b) return; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); };
  const applyFeel = () => { const r = document.documentElement; r.classList.toggle('no-anim', D.settings.anim === false); r.classList.toggle('compact', !!D.settings.compact); };
  applyFeel();

  // A page that was navigated to eases in; a page redrawn in place does not move.
  const _go = go;
  go = function (page, id, opt) {
    const was = View.page + '|' + View.id; _go(page, id, opt);
    if (was !== View.page + '|' + View.id) enter();
  };
  let enterT = 0;
  const enter = () => { const p = $('#page'); if (!p) return; p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); clearTimeout(enterT); enterT = setTimeout(() => p.classList.remove('enter'), 750); };
  enter();

  // Player bar: two more buttons, and the song's cover and name ease in when the song changes.
  // The bar and panel are rebuilt several times as a song starts (picked, found, live). Re-running the ease-in each
  // time made it jump twice, so a rebuild inside the animation's window carries on from where it was.
  const carry = (sel, at) => {
    const el = $(sel); const age = Date.now() - at; if (!el || age > 420) return;
    el.classList.add('swap'); el.style.setProperty('--swap-skip', `-${age}ms`);
  };
  const _bar = render.bar.bind(render); let barKey = '', barAt = 0;
  render.bar = function () {
    _bar();
    const l = $('#bar [data-act="lyrics"]');
    if (l) l.insertAdjacentHTML('beforebegin', `<button class="icon-btn x-sleep" data-act="sleep" aria-label="Sleep timer">${I.moon}</button><button class="icon-btn x-focus" data-act="focus" title="Focus view (F)" aria-label="Focus view">${I.focus}</button>`);
    Sleep.paint(); link.now();
    const k = nowKey(); if (k !== barKey) { barKey = k; barAt = Date.now(); }
    carry('.pb-left', barAt);
  };
  const _panel = render.panel.bind(render); let panelKey = '', panelAt = 0;
  render.panel = function () { _panel(); const k = nowKey() + '|' + View.panelTab; if (k !== panelKey) { panelKey = k; panelAt = Date.now(); } carry('#panel .np-scroll', panelAt); };
  const _side = render.side.bind(render);
  render.side = function () {
    _side();
    const set = $('#side [data-go="settings"]');
    if (set && !$('#side [data-go="stats"]')) set.insertAdjacentHTML('beforebegin', `<button class="nav${View.page === 'stats' ? ' on' : ''}" data-go="stats">${I.stats}<span>Your stats</span></button>`);
  };

  const _act = act;
  act = function (a, b) {
    if (a === 'sleep') return Sleep.menu();
    if (a === 'focus') return Focus.toggle();
    if (a === 'like-cur') burst(b);
    if (a === 'rename-playlist') {
      const p = D.playlists.find((x) => x.id === View.id); if (!p) return;
      const done = () => { const v = ($('#plname')?.value || '').trim(); if (v) { p.name = v; save(); render.side(); render.page(); } Modal.close(); };
      Modal.open({ className: 'rename', render: () => `<div class="ts"><h2>Rename playlist</h2><div class="field"><input id="plname" value="${esc(p.name)}" maxlength="80" autofocus></div><div class="ts-foot"><span></span><button class="btn" data-a="ok">Save</button></div></div>`, acts: { x: () => Modal.close(), ok: done } });
      const f = $('#plname'); if (f) { f.select(); f.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); }); }
      return;
    }
    return _act(a, b);
  };

  document.addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]');
    if (x) {
      const k = x.dataset.x;
      if (k === 'export') Backup.copy(); else if (k === 'download') Backup.file(); else if (k === 'import') Backup.restore();
      else if (k === 'span') { View.statSpan = x.dataset.id; redrawSettings(); }
      return;
    }
    const s = e.target.closest('[data-xs]');
    if (s) {
      const k = s.dataset.xs, on = !s.classList.contains('on');
      D.settings[k] = on; save(); applyFeel(); s.classList.toggle('on', on); s.setAttribute('aria-checked', String(on));
      return;
    }
    if (e.target.closest('#bar .pb-left .cv') && S.cur) Focus.open();
  });

  document.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); Pal.open(); return; }
    if (mod && e.key === ',') { e.preventDefault(); go('settings'); return; }
    if (e.key === 'Escape' && Focus.el && !Modal.el && !Pal.el) { Focus.close(); return; }
    if ((e.target.matches && e.target.matches('input, textarea, select')) || mod || e.altKey || Pal.el) return;
    const k = e.key.toLowerCase();
    if (k === 'f') Focus.toggle(); else if (k === 's') Sleep.menu(); else if (k === 'n') next(); else if (k === 'p') prev(); else if (k === 'q') act('queue');
  });

  // Hovering the seek bar shows the time under the pointer; the wheel over the volume changes it.
  const tip = document.createElement('div'); tip.id = 'seektip'; document.body.appendChild(tip);
  document.addEventListener('pointermove', (e) => {
    const s = e.target.closest && e.target.closest('#seek');
    if (!s || !S.cur || S.ad || !S.duration) { tip.classList.remove('on'); return; }
    const b = s.getBoundingClientRect(), r = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width));
    tip.textContent = clock(r * S.duration); tip.style.left = e.clientX + 'px'; tip.style.top = b.top + 'px'; tip.classList.add('on');
  });
  document.addEventListener('wheel', (e) => { if (e.target.closest && e.target.closest('#vol, #volicon')) { e.preventDefault(); setVolume(S.volume + (e.deltaY < 0 ? 0.05 : -0.05)); } }, { passive: false });


  // ---------- Discord: "Listening to <song>" on your profile, with a Listen along button ----------
  const Discord = {
    status: '', last: '', sentAt: 0, busy: false,
    cfg() { return D.settings.discord || (D.settings.discord = { on: false, id: '' }); },
    activity() {
      const t = S.cur;
      if (!t || !S.playing || S.ad || S.finding || !t.title) return null;
      const vid = S.playingVideo || S.curVid || '', dur = S.duration || 0, start = Date.now() - posNow() * 1000;
      const pad = (v) => { v = String(v || '').slice(0, 128); return v.length < 2 ? v + ' ' : v; };
      const a = { type: 2, status_display_type: 2, details: pad(t.title), state: pad(t.artist ? 'by ' + t.artist : 'on Tide'), timestamps: dur ? { start: Math.round(start), end: Math.round(start + dur * 1000) } : { start: Math.round(start) } };
      if (/^https:\/\//.test(t.art || '') && t.art.length <= 256) a.assets = { large_image: t.art, large_text: pad(t.album || 'Tide') };
      if (this.cfg().along !== false) {
        const room = window.TideListen && TideListen.hostLink ? TideListen.hostLink() : '';   // hosting a room: friends join it live, in sync
        const url = room || (/^[\w-]{6,20}$/.test(vid) ? 'https://music.youtube.com/watch?v=' + vid : '');   // otherwise: the same song, not synced
        if (url) { a.buttons = [{ label: 'Listen along', url }]; a.details_url = url; }
      }
      return a;
    },
    tick(force) {
      const c = this.cfg();
      if (this.busy) return;
      const act = c.on && /^\d{15,22}$/.test(c.id) ? this.activity() : null;
      // The same song a little further on is the same card; Discord also allows only a few changes a minute.
      const key = act ? [act.details, act.state, (act.buttons || [{}])[0].url, Math.round(act.timestamps.start / 4000)].join('|') : (c.on ? 'idle' : 'off');
      if (!force && (key === this.last || Date.now() - this.sentAt < 4000)) return;
      if (!c.on && this.last === '' ) { this.last = key; return; }
      this.last = key; this.sentAt = Date.now(); this.busy = true;
      Native.call('discord', { id: c.id, activity: act }).then((r) => this.note(r === true ? 'ok' : String(r || '')), (e) => this.note(String(e && e.message || e))).finally(() => { this.busy = false; });
    },
    note(text) { if (text === this.status) return; this.status = text; const el = $('#dc-status'); if (el) el.textContent = this.say(); },
    say() {
      const c = this.cfg();
      if (!c.on) return 'Off.';
      if (!/^\d{15,22}$/.test(c.id)) return 'Paste your Application ID to finish.';
      if (this.status === 'ok') return S.cur && S.playing ? 'Showing on your Discord profile now.' : 'Connected. Your profile shows the song while one plays.';
      if (this.status === 'off' || !this.status) return 'Waiting for a song.';
      return this.status;
    },
    settings() {
      const c = this.cfg();
      return `<section><div><h3>Discord</h3><p>Shows “Listening to <i>the song</i>” on your Discord profile, with the cover, the artist, how far along it is, and a <b>Listen along</b> button. While you’re hosting a listen-along room, it opens your live room; otherwise it opens the same song for your friends. Discord’s desktop app has to be open on this computer.</p></div><button class="switch${c.on ? ' on' : ''}" data-dc="on" role="switch" aria-checked="${!!c.on}" aria-label="Discord"></button></section>
      ${c.on ? `<section class="wide"><div><div class="field"><input id="dc-id" inputmode="numeric" placeholder="Application ID (numbers)" value="${esc(c.id)}" spellcheck="false"><button class="btn ghost small" data-act="open" data-url="https://discord.com/developers/applications">Open Discord’s developer page</button></div>
        <p class="note" id="dc-status" style="margin-top:8px">${esc(this.say())}</p>
        <details class="adv"${c.id ? '' : ' open'}><summary>One-time setup (a minute)</summary><ol class="steps"><li>On Discord’s developer page, choose <b>New Application</b> and name it <b>Tide</b>. The name is what your profile says: “Listening to … on Tide”.</li><li>Copy its <b>Application ID</b> (General Information) and paste it above.</li><li>In Discord, check <b>Settings ▸ Activity Privacy ▸ Share your detected activities with others</b> is on.</li></ol></details>
        <label class="note" style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" data-dc="along" ${c.along !== false ? 'checked' : ''}> Add the Listen along button (friends see it; Discord doesn’t show you your own buttons)</label></div></section>` : ''}`;
    },
  };
  setInterval(() => Discord.tick(false), 2000);
  document.addEventListener('click', (e) => { const b = e.target.closest('button[data-dc="on"]'); if (!b) return; const c = Discord.cfg(); c.on = !c.on; save(); redrawSettings(); Discord.tick(true); });
  document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.dc === 'along') { Discord.cfg().along = e.target.checked; save(); Discord.last = ''; Discord.tick(true); } });
  document.addEventListener('input', (e) => { if (e.target.id !== 'dc-id') return; const c = Discord.cfg(); c.id = e.target.value.replace(/\D/g, '').slice(0, 22); save(); Discord.status = ''; Discord.last = ''; const el = $('#dc-status'); if (el) el.textContent = Discord.say(); Discord.tick(true); });

  // ---------- Settings ----------
  const sw = (k, on, h, d) => `<section><div><h3>${h}</h3><p>${d}</p></div><button class="switch${on ? ' on' : ''}" data-xs="${k}" role="switch" aria-checked="${on}" aria-label="${h}"></button></section>`;
  window.extrasSettings = () => sw('autoplay', D.settings.autoplay !== false, 'Autoplay', 'When your queue ends, Tide carries on with songs like the ones you played. Off: the music stops after the last song.')
    + sw('anim', D.settings.anim !== false, 'Animations', 'Pages ease in, covers lift, the heart pops. Turn off for a still, instant feel.')
    + sw('compact', !!D.settings.compact, 'Compact lists', 'Tighter rows and smaller covers, to fit more on screen.')
    + Discord.settings()
    + `<section><div><h3>Back up your Tide</h3><p>Likes, playlists, history, hidden and blocked, and settings live on this computer. Keep a copy, or bring one over from another computer.</p></div><div class="chips" style="justify-content:flex-end"><button class="btn ghost small" data-x="export">Copy</button><button class="btn ghost small" data-x="download">Save file</button><button class="btn ghost small" data-x="import">Restore…</button></div></section>`;

  // ---------- Controls from outside (Forma's player bar and island, tide:// links) ----------
  Native.on('command', (c) => {
    const a = c && c.action;
    if (a === 'like' && S.cur) { like(S.cur); render.panel(); }
    else if (a === 'shuffle' || a === 'repeat' || a === 'queue' || a === 'lyrics') act(a);
    else if (a === 'volume' && isFinite(+c.v)) setVolume(+c.v);
    else if (a === 'focus') Focus.open();
    else if (a === 'playquery' && c.q) { const q = String(c.q).slice(0, 200); toast('Finding “' + q + '”…'); Native.call('search', { q }).then((r) => { const hit = (Array.isArray(r) ? r : []).find((x) => x && x.videoId && !isBlocked(x)); if (hit) playList([hit], 0, { id: 'radio', name: 'Radio' }, { shuffle: false }); else toast('Nothing found for “' + q + '”'); }).catch(() => toast('Search didn’t work')); }
    else if (a === 'sleep') Sleep.menu();
  });
  const _setVolume = setVolume;
  setVolume = function (v) { _setVolume(v); link.now(); };
  const _like = like;
  like = function (t) { const r = _like(t); link.now(); return r; };

  window.TideX = { Sleep, Focus, Pal, Backup, Discord };
  render.side(); render.bar();
})();

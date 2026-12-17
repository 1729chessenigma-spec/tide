// Listen along: one person hosts a room, anyone with the link hears the same song at the same moment.
// The host's player is the truth. Friends follow it (play, pause, skip, seek); their own song picks leave the room.
(() => {
  const L = { ws: null, mode: '', code: '', hostKey: '', n: 1, names: [], off: 0, applying: false, last: null, hostPlaying: null, hostAway: false, timer: 0, hb: 0, retry: 0, sent: null };
  window.__tideListen = L;
  const $$ = (s) => document.querySelector(s);
  const origin = location.origin;
  const link = () => `${origin}/#/listen/${L.code}`;
  const myName = () => { try { return (D.settings.listenName || (D.spotify && D.spotify.user && D.spotify.user.name) || '').trim(); } catch { return ''; } };
  const wsUrl = (code) => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/room/${code}/ws`;
  const serverNow = () => Date.now() + L.off;

  // ---- the little pill at the top while you're in a room
  const pill = document.createElement('div'); pill.id = 'room-pill'; pill.hidden = true; document.body.appendChild(pill);
  function paintPill() {
    if (!L.mode) { pill.hidden = true; return; }
    pill.hidden = false;
    const who = L.mode === 'host' ? `You’re hosting · ${L.n} listening` : (L.hostAway ? 'Host is away…' : `Listening along · ${L.n} here`);
    pill.innerHTML = `<span class="live"></span><span>${who}</span>${L.mode === 'host' ? '<button data-ls="invite">Invite</button>' : '<button data-ls="react">💜</button>'}<button data-ls="leave">${L.mode === 'host' ? 'End' : 'Leave'}</button>`;
  }
  pill.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ls]'); if (!b) return;
    if (b.dataset.ls === 'leave') leave(); else if (b.dataset.ls === 'invite') inviteModal(); else if (b.dataset.ls === 'react') send({ type: 'react', e: ['💜', '🔥', '✨', '🎶'][Math.floor(Math.random() * 4)] });
  });

  function connect(code, hostKey) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl(code)); L.ws = ws; let welcomed = false;
      const t0 = Date.now();
      ws.onopen = () => { ws.send(JSON.stringify({ type: 'ping', t0 })); ws.send(JSON.stringify({ type: 'hello', name: myName() || 'Guest', hostKey: hostKey || undefined })); };
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.type === 'pong') { const t1 = Date.now(); L.off = m.s - (m.t0 + t1) / 2; }
        else if (m.type === 'welcome') { welcomed = true; if (m.s) L.off = m.s - Date.now() - 0; L.retry = 0; resolve(m); }
        else if (m.type === 'presence') { L.n = m.n; L.names = m.names; L.hostAway = L.mode === 'listener' && !m.hostHere; paintPill(); if (document.getElementById('room-n')) Modal.render(); }
        else if (m.type === 'state' && L.mode === 'listener') { L.last = m.state; apply(m.state, true); }
        else if (m.type === 'react') floatReact(m.e);
      };
      ws.onerror = () => { if (!welcomed) reject(new Error('Couldn’t reach the room')); };
      ws.onclose = () => { if (L.ws !== ws || !L.mode) return; L.ws = null; if (L.retry++ < 6) setTimeout(() => L.mode && connect(L.code, L.mode === 'host' ? L.hostKey : '').then((w) => { if (L.mode === 'listener' && w.state) apply(w.state, true); }).catch(() => {}), 1200 * L.retry); else { toast('Lost the room'); leave(true); } };
    });
  }
  const send = (o) => { if (L.ws && L.ws.readyState === 1) L.ws.send(JSON.stringify(o)); };
  function floatReact(e) { const s = document.createElement('div'); s.className = 'react-float'; s.textContent = e; s.style.left = 30 + Math.random() * 40 + 'vw'; document.body.appendChild(s); setTimeout(() => s.remove(), 2300); }

  // ---- hosting
  async function host() {
    if (L.mode) return inviteModal();
    const r = await fetch('/api/room', { method: 'POST' }).then((x) => x.json()).catch(() => null);
    if (!r || !r.code) return toast('Couldn’t start a room');
    L.code = r.code; L.hostKey = r.hostKey; L.mode = 'host'; L.n = 1;
    try { sessionStorage.setItem('tide.room', JSON.stringify({ code: r.code, hostKey: r.hostKey })); } catch (_) {}
    await connect(r.code, r.hostKey).catch(() => toast('Couldn’t reach the room'));
    paintPill(); inviteModal(); clearInterval(L.timer); L.timer = setInterval(hostTick, 1000); hostTick(true);
  }
  function snapshot() {
    const t = S.cur; if (!t || !S.expected || String(S.expected).startsWith('local:')) return null;
    return { track: { title: t.title, artist: t.artist, art: t.art || '', duration: S.duration || t.duration || 0, videoId: (window.__tideReal && window.__tideReal(S.expected)) || S.expected }, playing: !!S.playing && !S.ad, position: posNow() };
  }
  function hostTick(force) {
    if (L.mode !== 'host') return; const s = snapshot(); if (!s) return;
    const p = L.sent, expectPos = p ? p.position + (p.playing ? (Date.now() - p.at) / 1000 : 0) : 0;
    if (force || !p || p.track.videoId !== s.track.videoId || p.playing !== s.playing || Math.abs(expectPos - s.position) > 1.5 || Date.now() - p.at > 4000) {
      L.sent = { ...s, at: Date.now() }; send({ type: 'state', ...s });
    }
  }

  // ---- joining
  async function join(code) {
    if (L.mode) leave(true);
    L.code = code; L.mode = 'listener'; L.hostAway = false;
    try { const w = await connect(code, ''); paintPill(); history.replaceState(null, '', location.pathname + location.search + '#/listen/' + code); if (w.state) apply(w.state, true); else toast('Waiting for the host to play something'); }
    catch { L.mode = ''; paintPill(); toast('That room isn’t there any more'); }
  }
  async function apply(st, fresh) {
    if (L.mode !== 'listener' || !st || !st.track || !st.track.videoId) return;
    if (L.applying) { L.pending = st; return; }
    L.applying = true;
    try {
      const tr = st.track, target = () => st.position + (st.playing ? (serverNow() - st.at) / 1000 : 0);
      const trackChanged = S.expected !== tr.videoId;
      if (trackChanged) {
        await playList([{ title: tr.title, artist: tr.artist, art: tr.art, duration: tr.duration, videoId: tr.videoId, adopted: true }], 0, { kind: 'room', name: 'Listen along' });
        for (let i = 0; i < 60 && !(S.live && S.expected === tr.videoId); i++) await new Promise((r) => setTimeout(r, 150));
      }
      const t = Math.max(0, target());
      if (trackChanged || Math.abs(posNow() - t) > 2.5) seek(t);
      const hostChanged = L.hostPlaying !== st.playing;
      if (trackChanged || hostChanged) {
        L.hostPlaying = st.playing;
        if (st.playing && !S.playing) toggle(); else if (!st.playing && S.playing) toggle();
      }
    } finally { L.applying = false; if (L.pending) { const p = L.pending; L.pending = null; apply(p); } }
  }

  function leave(quiet) {
    clearInterval(L.timer); const ws = L.ws; L.ws = null; const was = L.mode; L.mode = ''; L.hostPlaying = null; L.sent = null;
    try { ws && ws.close(); } catch (_) {}
    try { sessionStorage.removeItem('tide.room'); } catch (_) {}
    if (location.hash.startsWith('#/listen/')) history.replaceState(null, '', location.pathname + location.search);
    paintPill(); if (!quiet && was) toast(was === 'host' ? 'Room ended' : 'Left the room');
  }

  // ---- screens
  function inviteModal() {
    Modal.open({ className: 'room-card-wrap', render: () => `<div class="room-card"><h2>Listen along</h2><p>Anyone with this link hears what you hear, in sync. They’ll need to tap Join once so their browser lets the music start.</p>
      <div class="room-link"><input readonly value="${esc(link())}" onclick="this.select()"><button class="btn" data-a="copy">Copy</button></div>
      <p id="room-n">${L.n} listening now${L.names.length ? ' · ' + esc(L.names.join(', ')) : ''}</p>
      <div class="row"><button class="btn ghost" data-a="end">End room</button><button class="btn" data-a="done">Done</button></div></div>`,
      acts: { copy: () => { copy(link()); }, done: () => Modal.close(), end: () => { Modal.close(); leave(); } } });
  }
  function joinModal(code) {
    Modal.open({ className: 'room-card-wrap', render: () => `<div class="room-card"><h2>You’ve been invited</h2><p>Join the room <b>${esc(code)}</b> to listen along. Your music will follow the host’s: play, pause, skips and all.</p>
      <div class="row"><button class="btn ghost" data-a="no">Not now</button><button class="btn" data-a="yes" autofocus>Join</button></div></div>`,
      acts: { no: () => { Modal.close(); history.replaceState(null, '', location.pathname + location.search); }, yes: () => { Modal.close(); join(code); } } });
  }

  // ---- hooks into the app
  const prevStart = start; start = function () { if (L.mode === 'listener' && !L.applying) leave(false); return prevStart.apply(this, arguments); };
  const prevNext = next; next = function (auto) { if (L.mode === 'listener' && auto) return; return prevNext.apply(this, arguments); };
  const prevPrev = prev; prev = function () { if (L.mode === 'listener') return; return prevPrev.apply(this, arguments); };

  const prevBar = render.bar;
  render.bar = function () {
    prevBar.apply(this, arguments);
    const r = document.querySelector('#bar .pb-right'); if (r && !r.querySelector('.listen-btn')) { const b = document.createElement('button'); b.className = 'icon-btn listen-btn'; b.title = 'Listen along'; b.setAttribute('aria-label', 'Listen along'); b.innerHTML = icon('users') || '👥'; if (!b.querySelector('path')) b.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13Zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 1.9 2 3.4V19h6v-2.5c0-2.3-4.700-3.500-7-3.500Z" fill="currentColor"/></svg>'; r.prepend(b); }
  };
  document.addEventListener('click', (e) => { if (e.target.closest('.listen-btn')) { e.preventDefault(); if (L.mode === 'listener') toast('You’re listening along. Use Leave at the top to stop.'); else host(); } });
  render.bar();

  // a link opened with #/listen/CODE
  const fromHash = () => { const m = /^#\/listen\/([a-z0-9]{4,12})$/.exec(location.hash); if (m && L.code !== m[1]) joinModal(m[1]); };
  window.addEventListener('hashchange', fromHash); setTimeout(fromHash, 600);
  // a refresh while hosting keeps the room
  try { const k = JSON.parse(sessionStorage.getItem('tide.room') || 'null'); if (k && !/^#\/listen\//.test(location.hash)) { L.code = k.code; L.hostKey = k.hostKey; L.mode = 'host'; connect(k.code, k.hostKey).then(() => { paintPill(); L.timer = setInterval(hostTick, 1000); }).catch(() => { L.mode = ''; }); } } catch (_) {}
})();

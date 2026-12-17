// Tide sync: the same library on every device (Mac, iPhone, website), and "pick up where you left off".
// Your library lives on Tide's website server under a long private code. Every device with the code keeps in step:
//  - liked songs, playlists (with order and covers), history, taste and hidden/blocked lists are merged, never overwritten
//  - volume, theme and layout stay on each device
//  - the song playing now is shared, so another device can offer "Play here" and carry on at the same second
// A merge is three-way: what this device has, what the server has, and what both had at the last sync. That is how a delete on one
// device removes the song on the others, while two devices that only ever ADD things keep everything.
(() => {
  const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
  const K = (t) => keyOf(t);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const hash = (s) => { s = String(s || ''); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length; };
  const cfg = () => (D.sync || (D.sync = {}));
  const site = () => (location.protocol.startsWith('http') ? location.origin : String((D.settings && D.settings.site) || 'https://tide.tidemusic.workers.dev').trim().replace(/\/+$/, ''));
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const devName = () => /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : location.protocol.startsWith('http') ? 'the website' : /Windows/.test(ua) ? 'Windows' : 'Mac';

  // ---------- the code ----------
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(26)), (b) => ALPHA[b % ALPHA.length]).join('');
  const parseCode = (v) => { const s = String(v || '').toLowerCase().replace(/[^a-z0-9]/g, ''); return s.length >= 20 && s.length <= 64 ? s : ''; };
  const pretty = (c) => String(c || '').toUpperCase().replace(/(.{5})(?=.)/g, '$1-');

  // ---------- merging ----------
  /// Two lists of things with a key. Result = (both) + (added on either side) - (removed on either side, judged against `base`).
  /// `changed(item)` says an item was edited since the base, which rescues it from a delete on the other side.
  function arr3(L, R, base, key, pick, changed) {
    const lm = new Map(L.map((x) => [key(x), x])), rm = new Map(R.map((x) => [key(x), x])), bs = base ? new Set(base) : null;
    const keep = (k) => {
      const l = lm.has(k), r = rm.has(k);
      if (l && r) return true;
      if (!bs) return true;                                  // no base yet (first sync): keep everything
      if (l) return !bs.has(k) || !!(changed && changed(lm.get(k)));     // gone from the server: a delete, unless edited here
      if (r) return !bs.has(k) || !!(changed && changed(rm.get(k)));
      return false;
    };
    const lk = [...lm.keys()], rk = [...rm.keys()];
    const localMoved = !bs || !same(lk, base), remoteMoved = !bs || !same(rk, base);
    const primary = remoteMoved && !localMoved ? R : L, other = primary === R ? L : R, pk = new Set(primary.map(key));
    const out = [], seen = new Set();
    for (const x of [...other.filter((x) => !pk.has(key(x))), ...primary]) {
      const k = key(x); if (seen.has(k) || !keep(k)) continue; seen.add(k);
      out.push(pick ? pick(lm.get(k), rm.get(k), k) : x);
    }
    return out;
  }
  const richer = (a, b) => (!a ? b : !b ? a : a.art || !b.art ? a : b);
  /// Two keyed maps (hidden songs and artists): a side that changed an entry wins; a delete counts as a change.
  function map3(L, R, B) {
    L = L || {}; R = R || {}; const out = {};
    for (const k of new Set([...Object.keys(L), ...Object.keys(R)])) {
      const l = L[k], r = R[k], b = B ? B[k] : undefined;
      if (l === r) { if (l !== undefined) out[k] = l; continue; }
      if (!B) { out[k] = l !== undefined ? l : r; continue; }
      const v = l === b ? r : r === b ? l : (l !== undefined ? l : r);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  const plBase = (p) => ({ name: p.name || '', artH: hash(p.art || ''), keys: (p.tracks || []).map(K) });
  const plChanged = (b) => (p) => !b || !b[p.id] || b[p.id].name !== (p.name || '') || b[p.id].artH !== hash(p.art || '') || !same(b[p.id].keys, (p.tracks || []).map(K));
  function mergePl(l, r, b) {
    const name = b ? (l.name !== b.name ? l.name : r.name) : l.name, art = b ? (hash(l.art || '') !== b.artH ? l.art : r.art) : (l.art || r.art);
    const tracks = arr3(l.tracks || [], r.tracks || [], b && b.keys, K, (x, y) => richer(x, y));
    return { ...r, ...l, name, art, tracks };
  }
  const histKey = (h) => K(h.t) + '@' + h.at;
  function merge(L, R, B) {
    const bp = B && B.pl;
    const liked = arr3(L.liked || [], R.liked || [], B && B.liked, K, richer);
    const lp = new Map((L.playlists || []).map((p) => [p.id, p])), rp = new Map((R.playlists || []).map((p) => [p.id, p]));
    const playlists = arr3(L.playlists || [], R.playlists || [], B && B.plIds, (p) => p.id, (l, r) => (l && r ? mergePl(l, r, bp && bp[l.id]) : l || r), plChanged(bp))
      .filter(Boolean);
    const seen = new Set(), history = [];
    for (const h of [...(L.history || []), ...(R.history || [])].sort((a, b) => b.at - a.at)) { if (!h || !h.t) continue; const k = histKey(h); if (seen.has(k)) continue; seen.add(k); history.push(h); if (history.length >= 4000) break; }
    const lt = L.taste || {}, rt = R.taste || {};
    const taste = (rt.updated || 0) > (lt.updated || 0) ? rt : lt;
    const hide = { songs: map3(L.hide && L.hide.songs, R.hide && R.hide.songs, B && B.hide && B.hide.songs), artists: map3(L.hide && L.hide.artists, R.hide && R.hide.artists, B && B.hide && B.hide.artists) };
    void lp; void rp;
    return { v: 1, liked, playlists, history, taste, hide };
  }
  const makeBase = (M) => ({ liked: M.liked.map(K), plIds: M.playlists.map((p) => p.id), pl: Object.fromEntries(M.playlists.map((p) => [p.id, plBase(p)])), hide: JSON.parse(JSON.stringify(M.hide || { songs: {}, artists: {} })) });
  const capped = (M) => ({ ...M, history: M.history.slice(0, 3000) });
  /// What matters for "did anything change": keys, names, orders, not artwork or play counts inside a track.
  const digest = (d) => hash(JSON.stringify([(d.liked || []).map(K), (d.playlists || []).map((p) => [p.id, p.name, hash(p.art || ''), (p.tracks || []).map(K)]), (d.history || []).length, d.history && d.history[0] && d.history[0].at, d.hide, d.taste && d.taste.updated]));
  const snap = () => ({ v: 1, liked: D.liked || [], playlists: D.playlists || [], history: (D.history || []).slice(0, 3000), taste: D.taste, hide: D.hide || { songs: {}, artists: {} } });

  // ---------- talking to the server ----------
  async function api(path, body) {
    const c = cfg(), ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, to = ctl && setTimeout(() => ctl.abort(), 25000);
    try {
      const r = await fetch(`${site()}/api/sync/${c.code}${path}`, body === undefined ? { cache: 'no-store', signal: ctl && ctl.signal } : { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(body), signal: ctl && ctl.signal });
      let j = null; try { j = await r.json(); } catch (_) { /* empty */ }
      return { status: r.status, j };
    } finally { if (to) clearTimeout(to); }
  }

  let busy = false, lastDig = '', lastRun = 0, again = 0, listeners = [];
  const status = () => { const c = cfg(); return !c.code ? '' : busy ? 'Syncing…' : c.err ? 'Couldn’t reach the server. Will try again.' : c.last ? `Synced ${ago(c.last)} · ${(D.liked || []).length} liked · ${(D.playlists || []).length} playlists` : 'Waiting for the first sync…'; };
  const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 10 ? 'just now' : s < 60 ? 'a few seconds ago' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };
  const paint = () => { const el = document.getElementById('sy-status'); if (el) el.textContent = status(); };

  function apply(M) {
    const before = digest(snap());
    D.liked = M.liked; D.playlists = M.playlists; D.history = M.history; D.taste = { ...D.taste, ...M.taste }; D.hide = { ...D.hide, ...M.hide };
    const after = digest(snap());
    lastDig = after;
    if (before === after) return;
    save();
    try {
      const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
      render.side(); render.bar();
      if (!typing && typeof render.page === 'function') render.page();
    } catch (_) { /* a page that isn't up */ }
  }

  async function sync() {
    const c = cfg(); if (!c.code) return;
    if (busy) { again = 1; return; }
    busy = true; paint(); lastRun = Date.now();
    try {
      for (let tries = 0; tries < 4; tries++) {
        const g = await api('/doc');
        if (g.status !== 200 || !g.j) throw new Error('pull ' + g.status);
        const R = g.j.doc ? JSON.parse(g.j.doc) : null, L = snap();
        const M = R ? merge(L, R, c.base || null) : { ...L, history: (D.history || []).slice(0, 4000) };
        apply(M);
        if (!R || digest(capped(M)) !== digest(R)) {
          const p = await api('', { ifRev: g.j.rev, doc: JSON.stringify(capped(M)) });
          if (p.status === 409) continue;                 // somebody synced in between: merge again
          if (p.status !== 200) throw new Error('push ' + p.status);
        }
        c.base = makeBase(M); c.last = Date.now(); c.err = ''; save();
        break;
      }
    } catch (e) { c.err = String(e && e.message || e); }
    busy = false; paint(); listeners.forEach((f) => { try { f(); } catch (_) { /* ignore */ } });
    if (again) { again = 0; setTimeout(sync, 1500); }
  }

  // ---------- what's playing now ----------
  const H = { owner: '', now: null, off: 0, mineAt: 0, push: { k: '', playing: null, pos: 0, t: 0 }, polling: false, shown: '' };
  const handoffOn = () => cfg().code && cfg().handoff !== false;
  const nowDoc = () => {
    const c = cfg(), t = S.cur; if (!t) return null;
    return { id: c.id, device: devName(), track: slim(t), pos: posNow(), playing: !!S.playing, queue: (Q.list || []).slice(Q.index + 1, Q.index + 16).map(slim), shuffle: !!Q.shuffle, repeat: Q.repeat || 'off' };
  };
  async function pushNow() {
    const d = nowDoc(); if (!d) return;
    H.push = { k: K(S.cur), playing: d.playing, pos: d.pos, t: Date.now() }; H.owner = d.id; H.mineAt = Date.now();
    try { await api('/now', d); } catch (_) { /* offline: the next tick tries again */ }
  }
  function watchLocal() {
    if (!handoffOn() || !S.cur || S.ad) return;
    const mine = H.owner === cfg().id;
    if (!S.playing && !mine) return;                       // a quiet device never speaks for the room
    const pos = posNow(), expect = H.push.pos + (H.push.playing ? (Date.now() - H.push.t) / 1000 : 0);
    if (K(S.cur) !== H.push.k || !!S.playing !== H.push.playing || Math.abs(pos - expect) > 4 || (S.playing && Date.now() - H.push.t > 25000)) pushNow();
  }
  const estPos = (n) => Math.max(0, (n.pos || 0) + (n.playing ? (Date.now() + H.off - n.at) / 1000 : 0));
  async function pollNow() {
    if (!handoffOn() || H.polling) return; H.polling = true;
    try {
      const g = await api('/now'); if (g.status !== 200 || !g.j) return;
      const n = g.j.now; H.off = g.j.s - Date.now(); H.now = n;
      if (!n || !n.track) { card(null); return; }
      H.owner = n.id;
      if (n.id === cfg().id) { card(null); return; }
      const newer = n.at > H.mineAt + H.off + 1500;
      if (n.playing && S.playing && !S.ad && newer && cfg().follow !== false) {      // another device started playing: this one steps aside
        try { toggle(); } catch (_) { /* ignore */ }
        toast(`Playing on ${n.device} now`); card(n); return;
      }
      if (!S.playing && cfg().dismissed !== n.at && Date.now() + H.off - n.at < 12 * 3600e3) card(n); else card(null);
    } catch (_) { /* offline */ } finally { H.polling = false; }
  }

  async function pickup(n) {
    card(null); cfg().dismissed = n.at; const want = estPos(n), t0 = Date.now(), key = K(n.track);
    try { await playList([n.track, ...(n.queue || [])], 0, { kind: 'handoff' }, { shuffle: false }); } catch (_) { return; }
    if (want < 4) return;
    let tries = 0;
    const iv = setInterval(() => {
      if (Date.now() - t0 > 35000 || tries >= 2) return clearInterval(iv);
      if (S.cur && K(S.cur) === key && S.playing && !S.ad && Date.now() - t0 > 1800) {
        const target = want + (n.playing ? (Date.now() - t0) / 1000 : 0);
        if (posNow() < target - 4) { seek(Math.min(target, (S.duration || 1e9) - 2)); tries++; } else clearInterval(iv);
      }
    }, 900);
  }

  // ---------- the "Play here" card ----------
  const css = document.createElement('style');
  css.textContent = `#sy-card{position:fixed;z-index:90;left:50%;bottom:104px;transform:translate(-50%,16px);opacity:0;pointer-events:none;display:flex;align-items:center;gap:12px;max-width:min(440px,calc(100vw - 24px));padding:10px 12px 10px 10px;border-radius:18px;background:rgba(24,24,26,.82);backdrop-filter:blur(24px) saturate(1.6);-webkit-backdrop-filter:blur(24px) saturate(1.6);border:.5px solid rgba(255,255,255,.14);box-shadow:0 18px 50px rgba(0,0,0,.5);color:#fff;transition:opacity .35s ease,transform .45s cubic-bezier(.2,.8,.2,1)}
#sy-card.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}
#sy-card .cv{width:46px;height:46px;border-radius:10px;background:#333 center/cover;flex:none}
#sy-card .tx{min-width:0;flex:1;line-height:1.25}#sy-card small{display:block;font-size:11.5px;opacity:.6;letter-spacing:.02em}
#sy-card b{display:block;font-size:14.5px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sy-card button{border:0;border-radius:999px;font:inherit;cursor:pointer}
#sy-card .go{background:#fff;color:#000;font-weight:700;font-size:14px;padding:9px 16px;min-height:38px}
#sy-card .x{background:transparent;color:#fff;opacity:.55;font-size:20px;width:30px;height:38px;padding:0}
@media (max-width:700px){#sy-card{bottom:calc(env(safe-area-inset-bottom,0px) + 150px)}}
.sy-code{display:block;font:600 14px ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;word-break:break-all;user-select:all;-webkit-user-select:all;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.06);margin-top:10px}
.sy-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.sy-row .btn{min-height:40px}`;
  const cardEl = document.createElement('div'); cardEl.id = 'sy-card'; cardEl.innerHTML = '<div class="cv"></div><div class="tx"><small></small><b></b></div><button class="go" data-sy="pickup">Play here</button><button class="x" data-sy="dismiss" aria-label="Dismiss">×</button>';
  const mount = () => { document.head.appendChild(css); document.body.appendChild(cardEl); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  function card(n) {
    if (!n) { cardEl.classList.remove('on'); return; }
    const t = n.track || {};
    cardEl.querySelector('.cv').style.backgroundImage = t.art ? `url("${String(t.art).replace(/"/g, '%22')}")` : '';
    cardEl.querySelector('small').textContent = `${n.playing ? 'Playing on' : 'Paused on'} ${n.device} · ${fmt(estPos(n))}`;
    cardEl.querySelector('b').textContent = `${t.title || ''}${t.artist ? ' · ' + String(t.artist).split(',')[0] : ''}`;
    cardEl.querySelector('.go').textContent = S.playing ? 'Switch here' : 'Play here';
    cardEl.classList.add('on');
  }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // ---------- Settings ----------
  const sw = (k, on, h, d) => `<section><div><h3>${h}</h3><p>${d}</p></div><button class="switch${on ? ' on' : ''}" data-sy="${k}" role="switch" aria-checked="${on}" aria-label="${h}"></button></section>`;
  const section = () => {
    const c = cfg();
    if (!c.code) return `<section class="wide"><div><h3>Sync between devices</h3><p>Keep the same Tide on your Mac, iPhone and the website: liked songs, playlists, history and what you’ve hidden. Pick up the song you’re playing on another device. Your library is stored on Tide’s website server under a long private code, and anyone who has the code can read it.</p>
      <div class="sy-row"><button class="btn" data-sy="create">Turn on sync</button></div>
      <div class="field" style="margin-top:14px"><input id="sy-in" placeholder="Already have a code? Paste it here" spellcheck="false" autocomplete="off" autocapitalize="off"></div>
      <div class="sy-row"><button class="btn ghost small" data-sy="join">Connect with this code</button></div></div></section>`;
    return `<section class="wide"><div><h3>Sync between devices</h3><p id="sy-status">${esc(status())}</p>
      <code class="sy-code" id="sy-code">${c.show ? esc(pretty(c.code)) : '•••••-•••••-•••••-•••••-•••••-•'}</code>
      <div class="sy-row"><button class="btn ghost small" data-sy="copy">Copy code</button><button class="btn ghost small" data-sy="show">${c.show ? 'Hide' : 'Show'} code</button><button class="btn ghost small" data-sy="now">Sync now</button><button class="btn ghost small" data-sy="off">Turn off on this device</button></div>
      <p class="note" style="margin-top:10px">On your other devices: Settings, Sync between devices, paste this code. Keep it private.</p></div></section>`
      + sw('handoff', c.handoff !== false, 'Hand off what’s playing', 'Other devices show “Play here” with the song, the spot you’re at and what’s next in the queue.')
      + sw('follow', c.follow !== false, 'Pause here when another device takes over', 'Start a song on your phone and this one steps aside, like Spotify Connect.');
  };
  const prev = window.extrasSettings;
  window.extrasSettings = () => (prev ? prev() : '') + section();
  const redraw = () => { try { if (View.page === 'settings') render.page(); } catch (_) { /* ignore */ } };

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-sy]'); if (!b) return;
    const a = b.dataset.sy, c = cfg();
    if (a === 'pickup') { if (H.now) pickup(H.now); return; }
    if (a === 'dismiss') { if (H.now) c.dismissed = H.now.at; card(null); save(); return; }
    if (a === 'create') { c.code = newCode(); c.id = c.id || newCode().slice(0, 10); c.base = null; c.show = true; c.err = ''; save(); redraw(); sync(); return; }
    if (a === 'join') { const code = parseCode((document.getElementById('sy-in') || {}).value); if (!code) { toast('That doesn’t look like a sync code'); return; } c.code = code; c.id = c.id || newCode().slice(0, 10); c.base = null; c.show = false; c.err = ''; save(); redraw(); toast('Connected. Syncing your library…'); sync(); return; }
    if (a === 'copy') { try { await navigator.clipboard.writeText(pretty(c.code)); toast('Sync code copied'); } catch (_) { c.show = true; redraw(); toast('Select the code and copy it'); } return; }
    if (a === 'show') { c.show = !c.show; redraw(); return; }
    if (a === 'now') { sync(); pollNow(); return; }
    if (a === 'off') { c.code = ''; c.base = null; c.last = 0; c.show = false; H.owner = ''; card(null); save(); redraw(); toast('Sync is off on this device. Your library stays here.'); return; }
    if (a === 'handoff' || a === 'follow') { c[a] = c[a] === false; save(); redraw(); if (a === 'handoff' && c.handoff) pollNow(); }
  });

  // ---------- when to sync ----------
  const visible = () => !document.hidden;
  setInterval(() => {                       // a change on this device goes out within seconds; otherwise a gentle pull
    const c = cfg(); if (!c.code || !visible()) return;
    const d = digest(snap());
    if (d !== lastDig && Date.now() - lastRun > 8000) { lastDig = d; sync(); }
    else if (Date.now() - lastRun > 60000) sync();
    paint();
  }, 4000);
  setInterval(() => { if (cfg().code && visible()) { watchLocal(); } }, 1500);
  setInterval(() => { if (cfg().code && visible()) pollNow(); }, 7000);
  document.addEventListener('visibilitychange', () => { if (visible() && cfg().code) { sync(); pollNow(); } });
  window.addEventListener('focus', () => { if (cfg().code) { sync(); pollNow(); } });
  setTimeout(() => { try { lastDig = digest(snap()); } catch (_) { /* ignore */ } if (cfg().code) { sync(); pollNow(); } }, 3000);

  window.TideSync = { sync, pollNow, pickup, merge, makeBase, digest, parseCode, newCode, onSynced: (f) => listeners.push(f), _H: H, _card: card };
})();

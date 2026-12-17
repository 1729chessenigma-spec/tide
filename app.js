// Tide: your music, played by YouTube Music, shaped by what you love on Spotify.
'use strict';

// ---------- Small helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const low = (v) => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim();
const clock = (s) => { s = Math.max(0, Math.floor(+s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };
const lead = (artist) => String(artist || '').split(/\s*(?:,|&|\sfeat\.?\s|\sft\.?\s|\sx\s)\s*/i)[0].trim();
const keyOf = (t) => low(t.title).replace(/\s*[([].*?[)\]]/g, '') + '|' + low(lead(t.artist));
const rnd = (n) => { if (window.crypto && crypto.getRandomValues) { const u = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n; do crypto.getRandomValues(u); while (u[0] >= lim); return u[0] % n; } return Math.floor(Math.random() * n); };
const shuffleArr = (a, seed) => {
  const b = a.slice();
  if (seed !== undefined) { let s = Math.floor(seed * 2 ** 31) || 7; for (let i = b.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = (s >>> 8) % (i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; }   // seeded: the daily mixes stay stable
  for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; }   // a true Fisher–Yates on crypto randomness
  // true randomness clumps (three songs by one artist in a row feels "not random"), so pull repeats apart where we can
  const who = (t) => String((t && t.artist) || '').split(/\s*(?:,|&|\sfeat\.?\s|\sft\.?\s|\sx\s)\s*/i)[0].trim().toLowerCase();
  for (let i = 1; i < b.length; i++) {
    if (!who(b[i]) || who(b[i]) !== who(b[i - 1])) continue;
    for (let k = 1; k < Math.min(b.length - i, 14); k++) {
      const j = i + k, x = who(b[j]), y = who(b[i]);
      if (x !== who(b[i - 1]) && x !== who(b[i + 1]) && y !== who(b[j - 1]) && (j + 1 >= b.length || y !== who(b[j + 1]))) { [b[i], b[j]] = [b[j], b[i]]; break; }
    }
  }
  return b;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };

const P = {
  home: '<path d="M3.5 10.2 12 3.5l8.5 6.7V20a.8.8 0 0 1-.8.8H15v-6.3H9v6.3H4.3a.8.8 0 0 1-.8-.8z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.7-3.7"/>',
  library: '<path d="M5 4v16M10 4v16M14.5 4.5l4.5 15.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  play: '<path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.3-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z"/>',
  pause: '<rect x="6.5" y="5" width="3.6" height="14" rx="1"/><rect x="13.9" y="5" width="3.6" height="14" rx="1"/>',
  next: '<path d="M5 5.8v12.4a1 1 0 0 0 1.56.83l8.9-6.2a1 1 0 0 0 0-1.66l-8.9-6.2A1 1 0 0 0 5 5.8z"/><rect x="17.4" y="5" width="2.2" height="14" rx="1"/>',
  prev: '<path d="M19 5.8v12.4a1 1 0 0 1-1.56.83l-8.9-6.2a1 1 0 0 1 0-1.66l8.9-6.2A1 1 0 0 1 19 5.8z"/><rect x="4.4" y="5" width="2.2" height="14" rx="1"/>',
  shuffle: '<path d="M16 4h4v4M4 19.5 20 4M20 16v4h-4M14.5 14.5 20 20M4 4.5l5 5"/>',
  repeat: '<path d="M17 2.5l3.5 3.5L17 9.5"/><path d="M3.5 11v-1A4 4 0 0 1 7.5 6h13"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20.5 13v1a4 4 0 0 1-4 4h-13"/>',
  heart: '<path d="M12 20.3s-7.4-4.5-9.1-9C1.7 8.2 3.6 4.9 7 4.6c2-.2 3.8.9 5 2.6 1.2-1.7 3-2.8 5-2.6 3.4.3 5.3 3.6 4.1 6.7-1.7 4.5-9.1 9-9.1 9z"/>',
  volume: '<path d="M11 5 6.5 9H3.5v6h3L11 19z"/><path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4M18.3 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M11 5 6.5 9H3.5v6h3L11 19z"/><path d="m21.5 9.5-5 5M16.5 9.5l5 5"/>',
  lyrics: '<path d="M4 6.5h16M4 12h11M4 17.5h7"/>',
  queue: '<path d="M4 6h12M4 11h12M4 16h7"/><path d="M17.5 14v6.5l4.5-3.25z"/>',
  panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15"/>',
  back: '<path d="m14.5 18-6-6 6-6"/>', fwd: '<path d="m9.5 18 6-6-6-6"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  sync: '<path d="M20.5 12a8.5 8.5 0 0 1-14.7 5.8M3.5 12A8.5 8.5 0 0 1 18.2 6.2"/><path d="M18.5 2.5v3.8h-3.8M5.5 21.5v-3.8h3.8"/>',
  'list.bullet': '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.6" cy="6" r=".9"/><circle cx="4.6" cy="12" r=".9"/><circle cx="4.6" cy="18" r=".9"/>',
  'water.waves': '<path d="M3 8c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.3-2 4.5-2 2.3 2 4.5 2M3 13c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.3-2 4.5-2 2.3 2 4.5 2M3 18c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.3-2 4.5-2 2.3 2 4.5 2"/>',
  note: '<path d="M9 18V5.5l10.5-2V16"/><circle cx="6.3" cy="18" r="2.7"/><circle cx="16.8" cy="16" r="2.7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  ellipsis: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  logo: '<path d="M2.5 13.2c2.6-3.6 4.7-3.6 7.3 0s4.7 3.6 7.3 0c1.6-2.2 3-2.8 4.4-1.8"/><path d="M2.5 18.4c2.6-3.6 4.7-3.6 7.3 0s4.7 3.6 7.3 0c1.6-2.2 3-2.8 4.4-1.8" opacity=".42"/><path d="M2.5 8c2.6-3.6 4.7-3.6 7.3 0s4.7 3.6 7.3 0c1.6-2.2 3-2.8 4.4-1.8" opacity=".18"/>',
};
const SOLID = new Set(['play', 'pause', 'next', 'prev']);
const icon = (name, solid) => `<svg class="i${SOLID.has(name) || solid ? ' solid' : ''}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;

// ---------- What Tide keeps ----------
const fresh = () => ({
  version: 1,
  liked: [],                 // tracks
  playlists: [],             // { id, name, art, tracks, spotifyId?, owner? }
  history: [],               // { t: track, at }
  taste: { artists: [], tracks: [], recent: [], genres: [], updated: 0, from: '' },
  forma: { plays: [], seen: 0 },
  spotify: { clientId: '', access: '', refresh: '', expires: 0, user: null, lastSync: 0, syncing: false, mode: '', enriched: 0 },
  hide: { songs: {}, artists: {} },   // 'hide' = stop recommending, 'block' = never play; songs by key, artists by lowercase name
  resolved: {},              // track key → YouTube video id
  settings: { fastAds: true, forma: true, volume: 0.8, panel: true, theme: 'mono', coverAccent: true },
});
let D = fresh();
let saveTimer = 0;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => Native.call('save', { data: JSON.stringify(D) }).catch(() => {}), 600); };

// ---------- Playing ----------
const Q = { list: [], index: -1, shuffle: false, repeat: 'off', origin: null, order: null };
const S = { cur: null, expected: '', playingVideo: '', live: false, page: '', startedAt: 0, playing: false, position: 0, stamp: Date.now(), duration: 0, ad: false, speeding: false, ended: 0, art: '', volume: 0.8, finding: false, ytmUp: [] };
const posNow = () => Math.min(S.duration || Infinity, S.position + (S.playing && !S.ad ? (Date.now() - S.stamp) / 1000 : 0));

/// Older Tides saved some wrong matches, and sometimes stored a song with the video of the one before it attached.
/// Forget them all once; each song is found again (correctly) the next time it plays.
function forgetOldLinks() {
  if (D.resolvedV === 4) return;
  D.resolved = {}; D.resolvedV = 4;
  for (const x of [...D.taste.tracks, ...D.liked, ...D.playlists.flatMap((p) => p.tracks), ...D.history.map((h) => h.t)]) if (x && x.videoId) delete x.videoId;
  save();
}
async function videoFor(t, bg = false) {
  forgetOldLinks();
  const bad = (D.badIds && D.badIds[keyOf(t)]) || [];
  if (t.videoId && !bad.includes(t.videoId)) return t.videoId;
  const k = keyOf(t);
  if (D.resolved[k] && !bad.includes(D.resolved[k])) return D.resolved[k];
  const q = [cleanTitle(t.title), lead(t.artist)].filter(Boolean).join(' ');
  const got = await Native.call('resolve', { q, all: true, bg }).catch(() => '');
  const id = Array.isArray(got) ? (pickVideo(t, got.filter((r) => r && !bad.includes(r.videoId)))?.videoId || '') : (got || '');
  if (id) { D.resolved[k] = id; const keys = Object.keys(D.resolved); if (keys.length > 6000) for (const x of keys.slice(0, 1000)) delete D.resolved[x]; save(); }
  return id || '';
}
/// The search result that really is this song: same title, same artist, about the same length; not a cover,
/// a sped-up or slowed edit, karaoke or a live take (unless that's what was asked for). YouTube Music's own order
/// only breaks ties.
const VERSION = /\b(slowed|reverb|sped[\s-]?up|nightcore|8d|karaoke|instrumental|cover|remix|live|acoustic|bass[\s-]?boost(ed)?|1[\s-]?hour|loop|edit audio|tiktok)\b/i;
function pickVideo(t, found) {
  const want = normT(t.title), who = low(lead(t.artist)), asked = VERSION.test(t.title);
  let best = null, top = -Infinity;
  found.forEach((r, i) => {
    if (!r || !r.videoId) return;
    let sc = -i * 3;
    const same = sameSong(r.title, t.title); sc += same ? 50 : -70;
    if (normT(r.title) === want) sc += 15;
    const by = low(r.artist || '');
    if (who) sc += by && (by.includes(who) || who.includes(low(lead(r.artist)))) ? 40 : -30;
    if (!asked && VERSION.test(r.title + ' ' + (r.album || ''))) sc -= 45;
    if (t.duration && r.duration) { const d = Math.abs(t.duration - r.duration); sc += d <= 3 ? 20 : d <= 10 ? 8 : d > 45 ? -25 : 0; }
    sc += r.kind === 'song' ? 30 : r.kind === 'video' ? 0 : -10;   // the track itself beats its video and uploads
    if (!same) return;                                            // never a different song, whatever YTM ranks first
    if (sc > top) { top = sc; best = r; }
  });
  dbg('pick', { want: t.title + ' — ' + t.artist, got: best ? best.title + ' — ' + best.artist + ' (' + best.kind + ') ' + best.videoId : 'nothing', of: found.slice(0, 8).map((r) => r.title + ' / ' + r.artist + ' / ' + (r.kind || '-')) });
  return best;
}
let playTurn = 0, shownPlaying = null;
/// Looks up the video for the song after this one while this one plays, so pressing Next starts at once instead of
/// waiting on a YouTube Music search. Quiet work: any real press takes priority over it.
async function prefetchNext() {
  if (!S.live || S.finding || S.ad) return;
  const n = Q.list[Q.index + 1]; if (!n || isBlocked(n)) return;
  try { await videoFor(n, true); } catch {}
}
/// A plain record of what Tide decided and why, written beside the app (for finding what went wrong).
const dbgBuf = []; let dbgTimer = 0;
function dbg(what, info) {
  dbgBuf.push(new Date().toISOString().slice(11, 23) + ' ' + what + ' ' + JSON.stringify(info || {}));
  clearTimeout(dbgTimer); dbgTimer = setTimeout(() => { const lines = dbgBuf.splice(0); Native.call('log', { lines }).catch(() => {}); }, 400);
}
// Search results carry small covers (quick to load); the song that plays is given its sharp one.
function sharpArt(t) {
  if (!t || !t.art) return t;
  const art = String(t.art).replace(/=w\d+-h\d+[^&/]*$/, '=w1200-h1200-l100-rj').replace(/=s\d+[^&/]*$/, '=s1200');
  return art === t.art ? t : { ...t, art };
}
async function playList(list, index = 0, origin = null, { shuffle = Q.shuffle } = {}) {
  if (!list.length) return;
  Radio.fresh = true;
  Q.list = list.slice(); Q.origin = origin; Q.shuffle = shuffle;
  if (shuffle) { const first = list[index]; const rest = shuffleArr(list.filter((_, i) => i !== index)); Q.list = [first, ...rest]; Q.index = 0; }
  else Q.index = Math.max(0, Math.min(index, list.length - 1));
  await start();
}
async function start(again = false) {
  if (!again) S.refoundKey = '';
  setTimeout(() => document.querySelectorAll('.opening').forEach((x) => x.classList.remove('opening')), 6000);
  let t = Q.list[Q.index]; if (!t) return;
  if (isBlocked(t)) {      // blocked: never played, whatever queued it
    dbg('blocked, skipped', { title: t.title, artist: t.artist });
    if (Q.index < Q.list.length - 1) { Q.index++; start(); return; }
    const u = Radio.take(); if (u) { playYtm(u); return; }
    toast('That song is blocked'); return;
  }
  const turn = ++playTurn;
  t = sharpArt(t); Q.list[Q.index] = t;
  S.cur = t; S.finding = true; S.live = false; S.expected = ''; S.position = 0; S.duration = t.duration || 0; S.stamp = Date.now(); S.ad = false;
  // A song whose YouTube Music id is already known starts first and draws after; otherwise show the "finding" state now.
  const fast = !!(t.videoId || (D.resolved && D.resolved[keyOf(t)]));
  if (!fast) { render.bar(); render.panel(); markRows(); lyrics.load(t); }
  const id = await videoFor(t);
  if (turn !== playTurn) return;
  S.finding = false; if (!fast) render.bar();
  if (!id) { toast(`Couldn’t find “${t.title}” on YouTube Music`); if (Q.index < Q.list.length - 1) { Q.index++; start(); } return; }
  // Whatever was playing before keeps reporting until YouTube Music's new page takes over; remember it so it's
  // never mistaken for the song Tide is opening (or for YouTube Music moving on by itself).
  S.live = false; S.expected = id; S.curVid = id; S.startedAt = Date.now(); PL.odd = 0;
  if (Radio.fresh) { Radio.fresh = false; Radio.begin(t, id); }
  dbg('play', { title: t.title, artist: t.artist, id });
  Native.call('play', { videoId: id }).catch(() => toast('YouTube Music isn’t answering'));
  if (fast) { render.bar(); render.panel(); markRows(); lyrics.load(t); }
  // Opening in place normally plays in well under a second; an ad can hold it a little. If it still hasn't begun
  // after 6 s, load the page outright.
  setTimeout(() => { if (turn === playTurn && !S.live && S.expected === id && !S.ad) { dbg('reload', { id }); Native.call('play', { videoId: id, reload: true }).catch(() => {}); } }, 6000);
  // Still nothing (or an ad that never ends): the player page is stuck. Build a fresh one.
  const stuck = () => { if (turn === playTurn && S.expected === id && (!S.live || S.ad)) { dbg('restart player', { id, ad: S.ad }); toast('Restarting the player…'); Native.call('restartPlayer').catch(() => {}).then(() => Native.call('play', { videoId: id, reload: true })).catch(() => {}); } };
  setTimeout(() => { if (!S.live) stuck(); }, 14000);
  setTimeout(() => { if (S.ad) stuck(); }, 22000);
  remember(t);
  link.now();
  // The next one is found while this plays, so it starts at once.
  // Four ahead, soon after this one starts, so Next is instant.
  [1, 2, 3, 4].forEach((n, i) => { const after = Q.list[Q.index + n]; if (after) setTimeout(() => { if (turn === playTurn) videoFor(after, true); }, 300 + i * 400); });
}
// Songs you skip within their first 30 seconds, three times, stop being recommended (Settings → Hidden & blocked undoes it).
function learnSkip() {
  const t = S.cur; if (!t || S.ad || !S.live || S.finding) return;
  if (posNow() > 30 || (S.duration && S.duration < 45)) return;
  const k = keyOf(t); D.skips = D.skips || {}; D.skips[k] = (D.skips[k] || 0) + 1;
  if (D.skips[k] >= 3 && !D.hide.songs[k]) {
    delete D.skips[k]; D.hide.songs[k] = { title: t.title, artist: lead(t.artist), mode: 'hide', auto: true };
    if (View.homeSnap) View.homeSnap.rec = recent();
    toast(`You skip “${t.title}” a lot. Tide won’t recommend it. Undo in Settings`);
  }
  save();
}

// The equaliser runs inside the player page; if it ever goes silent there, switch it off and carry on without it.
let eqToldAt = 0;
function eqTrouble(kind) {
  if (Date.now() - eqToldAt < 30_000) return; eqToldAt = Date.now();
  dbg('eq trouble', { kind });
  if (kind === 'silent') { toast('The equaliser stopped the sound on this computer, so it is off'); D.sound = { ...(D.sound || {}), on: false }; save(); pushEq(true); return; }
  D.sound = { ...(D.sound || {}), on: false }; save(); pushEq(true); toast('The equaliser isn’t supported here. Restarting the player without it…');
  Native.call('restartPlayer').catch(() => {}).then(() => { if (S.cur && S.expected) Native.call('play', { videoId: S.expected, reload: true }).catch(() => {}); });
}
// ---------- Autoplay ----------
// When Tide's own queue runs out, the next songs come from here. They stay anchored to the song you chose (and to
// songs you listened through), never to songs you skipped, so skipping can't walk you off into one artist or another genre.
const Radio = {
  anchors: [], pools: {}, loading: {}, played: [], recent: [], avoid: {}, plan: [], fresh: false, filling: false,
  begin(t, id) {                       // you chose this song: autoplay starts again from it
    this.anchors = [{ id, t: { title: t.title, artist: t.artist } }]; this.played = [id]; this.recent = [lead(t.artist).toLowerCase()]; this.avoid = {}; this.plan = []; S.ytmUp = [];
    this.pool(id).then(() => this.fill());
  },
  pool(id) {
    const c = this.pools[id]; if (c && Date.now() - c.at < 20 * 60_000) return Promise.resolve(c.list);
    if (this.loading[id]) return this.loading[id];
    return (this.loading[id] = Native.call('radio', { videoId: id }).then((list) => {
      list = (Array.isArray(list) ? list : []).filter((x) => x && x.id && x.title && !(VERSION.test(x.title) || /\b(lyrics?|mashup|type beat|full album|playlist|mix)\b/i.test(x.title))).map((x) => ({ title: x.title, artist: x.artist || '', art: hiRes(x.art || ''), videoId: x.id }));
      if (list.length) this.pools[id] = { list, at: Date.now() };
      return list;
    }).catch(() => []).then((l) => { delete this.loading[id]; return l; }));
  },
  credit(t, id) {                      // you listened through this one: its radio can steer what comes next
    if (!id || this.anchors.some((a) => a.id === id)) return;
    this.anchors.push({ id, t: { title: t.title, artist: t.artist } });
    if (this.anchors.length > 4) this.anchors.splice(1, 1);        // the song you chose stays; the oldest of the rest goes
    this.plan = this.plan.slice(0, 2);
  },
  skipped(t) { const a = lead(t.artist).toLowerCase(); if (a) this.avoid[a] = (this.avoid[a] || 0) + 1; this.plan = this.plan.filter((x) => lead(x.artist).toLowerCase() !== a); },
  ok(x, strict, ignoreAvoid) {
    if (!x.videoId || isBlocked(x) || isHidden(x)) return false;
    const a = lead(x.artist).toLowerCase();
    if (this.played.includes(x.videoId) || (!ignoreAvoid && (this.avoid[a] || 0) >= 2)) return false;
    if (S.cur && keyOf(S.cur) === keyOf(x)) return false;
    if (this.recentKeys.has(keyOf(x))) return false;
    if (strict) { const r = this.recent.slice(-8); if (r.slice(-4).includes(a) || r.filter((y) => y === a).length >= 2) return false; }
    return true;
  },
  get recentKeys() { return new Set(Q.list.slice(-60).map((t) => keyOf(t))); },
  choose() {
    const planned = new Set(this.plan.map((x) => x.videoId));
    for (const level of [0, 1, 2]) {
      const strict = level === 0, ig = level === 2;
      const cands = [];
      this.anchors.forEach((an, i) => {
        const c = this.pools[an.id]; if (!c) return;
        const w = i === 0 ? 0.5 : 0.5 / Math.max(1, this.anchors.length - 1);
        c.list.forEach((x, j) => { if (!planned.has(x.videoId) && this.ok(x, strict, ig) && !this.plan.some((p) => lead(p.artist).toLowerCase() === lead(x.artist).toLowerCase() && strict)) cands.push({ x, w: w * (1 - j / 80) * ((this.avoid[lead(x.artist).toLowerCase()] || 0) ? 0.4 : 1) }); });
      });
      if (!cands.length) continue;
      const sum = cands.reduce((n, c) => n + c.w, 0); let r = Math.random() * sum;
      for (const c of cands) { r -= c.w; if (r <= 0) return c.x; }
      return cands[cands.length - 1].x;
    }
    return null;
  },
  async fill() {
    if (this.filling) return; this.filling = true;
    try {
      for (const an of this.anchors) await this.pool(an.id);
      let guard = 0;
      while (this.plan.length < 5 && guard++ < 8) { const x = this.choose(); if (!x) break; this.plan.push(x); }
      S.ytmUp = this.plan.slice(); render.panel(); render.bar();
    } finally { this.filling = false; }
    if (!this.plan.length && this.anchors.length) {     // every pool is used up: start again from the latest song you finished
      const last = this.anchors[this.anchors.length - 1]; delete this.pools[last.id]; this.played = this.played.slice(-8);
    }
  },
  take() {
    let x; while ((x = this.plan.shift())) { if (this.ok(x, false, true)) break; x = null; }
    S.ytmUp = this.plan.slice(); this.fill();
    return x || null;
  },
};
function next(auto = false) {
  if (S.cur && S.curVid) {
    const heard = auto || (S.duration ? posNow() > S.duration * 0.5 : posNow() > 60);
    if (heard && !S.ad) Radio.credit(S.cur, S.curVid); else if (!heard && S.live && !S.ad && !S.finding) Radio.skipped(S.cur);
  }
  if (!auto) learnSkip();
  if (auto && Q.repeat === 'one') { if (S.playingVideo && S.playingVideo !== S.expected) start(); else { Native.call('seek', { t: 0 }); Native.call('resume'); } return; }
  if (Q.index < Q.list.length - 1) { Q.index++; start(); return; }
  if (Q.repeat === 'all' && Q.list.length) { Q.index = 0; start(); return; }
  if (auto && D.settings.autoplay === false) { if (S.playing) toggle(); return; }
  // Tide's own queue is spent: let YouTube Music's radio carry on, and Tide will adopt whatever it plays.
  { const u = Radio.take(); if (u) { playYtm(u); return; } }
  if (S.cur) { Radio.fill().then(() => { const u = Radio.take(); if (u) playYtm(u); else Native.call('ytnext'); }); return; }
  if (!auto && Q.list.length) { Q.index = 0; start(); }
}
// A song from YouTube Music's own Up Next: its video is known exactly, so it plays at once and joins Tide's queue.
function playYtm(x) {
  const t = { title: x.title, artist: x.artist, art: x.art, videoId: x.videoId, adopted: true };
  if (!x.videoId) { Native.call('ytnext'); return; }
  Q.list.splice(Q.index + 1, 0, t); Q.index++;
  if (Q.index > 80) { const cut = Q.index - 40; Q.list.splice(0, cut); Q.index -= cut; }   // the list never grows without end
  Radio.played.push(x.videoId); if (Radio.played.length > 80) Radio.played.shift();
  Radio.recent.push(lead(x.artist).toLowerCase()); if (Radio.recent.length > 20) Radio.recent.shift();
  start();
}
function prev() {
  if (posNow() > 4) { Native.call('seek', { t: 0 }); S.position = 0; S.stamp = Date.now(); return; }
  if (Q.index > 0) { Q.index--; start(); return; }
  Native.call('ytprev');
}
function toggle() {
  if (!S.cur) { const list = homeList(); if (list.length) playList(list, 0, { kind: 'home' }); return; }
  Native.call('toggle'); S.position = posNow(); S.stamp = Date.now(); S.playing = !S.playing; render.bar();
}
function seek(t) { Native.call('seek', { t }); S.position = t; S.stamp = Date.now(); tick(); }
function setVolume(v) { S.volume = D.settings.volume = Math.max(0, Math.min(1, v)); Native.call('volume', { v: S.volume }); save(); render.volume(); }
function playNext(t) { if (!S.cur) { playList([t], 0); return; } Q.list.splice(Q.index + 1, 0, t); toast(`Plays next: ${t.title}`); render.bar(); render.panel(); }
function addToQueue(t) { if (!S.cur) { playList([t], 0); return; } Q.list.push(t); toast(`Added to queue: ${t.title}`); render.panel(); }

// Titles compared loosely: "(Official Video)", "feat. …", accents and punctuation don't make two songs different.
const normT = (x) => cleanTitle(x).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s*[\(\[][^)\]]*[\)\]]/g, ' ').replace(/\s+(feat|ft|with)\.?\s.*$/, '').replace(/[^a-z0-9À-￿]+/g, ' ').trim();
function sameSong(a, b) {
  const x = normT(a), y = normT(b); if (!x || !y) return true;      // can't tell: don't fight it
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const A = new Set(x.split(' ')), B = y.split(' ');
  return B.filter((w) => A.has(w)).length / Math.max(1, Math.min(A.size, B.length)) >= 0.6;
}
// One rule: until the song Tide asked for is playing, nothing else counts as "playing" — not the song before it, not
// YouTube Music's own autoplay pick, not an ad's name. Once it plays, YouTube Music's player record for that video
// (its id, title and artist, which always agree) is the truth.
const PL = { odd: 0, lastLog: "" };
Native.on('player', (s) => {
  if (!s) return;
  if (String(S.expected || '').startsWith('local:')) return;          // a file from your computer is playing: the YouTube player has nothing to say
  const wasAd = S.ad;
  S.ad = !!s.ad; S.speeding = !!s.speeding; S.quality = s.quality || null;
  if (s.page && s.page !== S.page) { S.page = s.page; S.ended = +s.ended || 0; if (typeof pushEq === 'function') pushEq(true); }
  { const e = String(s.eq || '').split(':')[0]; if (e === 'broken' || e === 'silent') eqTrouble(e); }
  const ended = +s.ended > S.ended; if (ended) S.ended = +s.ended;
  const vid = s.video || '';
  const ai = s.adInfo; const key = [vid, s.title, s.eq, S.ad, S.live, S.expected, ai ? [ai.cls, ai.overlays, ai.rate, ai.muted, ai.paused, ai.skip, ai.videos, Math.round(ai.at), ai.stage, Math.round(ai.loaded)] : ''].join('|');
  if (key !== PL.lastLog) { PL.lastLog = key; dbg('report', { vid, title: s.title, artist: s.artist, ad: S.ad, playing: s.playing, expected: S.expected, live: S.live, eq: s.eq, q: s.quality && s.quality.itag, cur: S.cur && S.cur.title, adInfo: ai || undefined }); }
  if (S.ad) { if (!wasAd) { render.bar(); render.panel(); } return; }
  if (wasAd) { render.bar(); render.panel(); }

  // 0. Tide is still finding the song you picked: whatever plays meanwhile is the old one; nothing to decide yet.
  if (S.finding) return;
  // 1. Waiting for the song Tide asked for.
  if (S.expected && !S.live) {
    const ours = vid === S.expected || (vid && s.title && S.cur && sameSong(s.title, S.cur.title) && sameArtist(s.artist, S.cur.artist));
    if (ours) {
      if (vid !== S.expected) { dbg('alias', { from: S.expected, to: vid }); S.expected = vid; if (!S.cur.adopted) { D.resolved[keyOf(S.cur)] = vid; save(); } }
      S.live = true; S.finding = false; S.playingVideo = vid; PL.odd = 0;
      document.querySelectorAll('.opening').forEach((x) => x.classList.remove('opening'));
      dbg('live', { vid, title: s.title });
      clearTimeout(PL.pre); PL.pre = setTimeout(prefetchNext, 1200);
    } else {
      const waited = Date.now() - S.startedAt;
      if (waited > 15000 && vid && s.title && s.playing) { dbg('give up waiting, follow', { vid, title: s.title }); adoptPlaying(s); return; }
      render.play(); return;                                     // the old song or YTM's own pick: not ours, not shown
    }
  }
  // 2. Something is playing and Tide isn't tracking anything (opened onto a playing page): follow it.
  if (!S.cur || !S.expected) { if (vid && s.title && s.playing) adoptPlaying(s); return; }
  // 3. Ours is playing.
  if (vid === S.expected) {
    S.playingVideo = vid;
    S.playing = !!s.playing; S.position = +s.position || 0; S.stamp = Date.now(); if (+s.duration > 0) S.duration = +s.duration;
    if (S.position > 90 && D.skips && D.skips[keyOf(S.cur)]) { delete D.skips[keyOf(S.cur)]; save(); }
    if (ended) { dbg('ended', { vid }); next(true); return; }
    if (s.title && !sameSong(s.title, S.cur.title)) {
      // The video Tide matched is really another song (an old wrong match): show the truth, forget the match.
      PL.odd = PL.odd || Date.now();
      if (Date.now() - PL.odd > 600) {
        PL.odd = 0; dbg('mismatch', { shown: S.cur.title, real: s.title, vid });
        if (!S.cur.adopted && S.refoundKey !== keyOf(S.cur)) {
          // You picked this song: never settle for another. Forget that video for it everywhere and find it again.
          const k = keyOf(S.cur); D.badIds = D.badIds || {}; D.badIds[k] = [...new Set([...(D.badIds[k] || []), vid])].slice(-6);
          delete D.resolved[k];
          for (const x of [...D.taste.tracks, ...D.liked, ...D.playlists.flatMap((p) => p.tracks), ...D.history.map((h) => h.t), ...Q.list]) if (x && x.videoId === vid && keyOf(x) === k) delete x.videoId;
          S.refoundKey = k; save(); start(true); return;
        }
        if (!S.cur.adopted) delete D.resolved[keyOf(S.cur)];
        showTruth(s); return;
      }
    } else {
      PL.odd = 0;
      let changed = false;
      if (!S.cur.art && s.art) { S.cur.art = hiRes(s.art); changed = true; }
      if (!S.cur.album && s.album) { S.cur.album = s.album; changed = true; }
      if (!S.cur.artist && s.artist) { S.cur.artist = s.artist; changed = true; }
      if (changed) { render.bar(); render.panel(); }
    }
  } else if (vid && s.title) {
    // 4. YouTube Music moved on by itself (its autoplay at a song's end, or a press on its own page). Tide's own
    // queue comes first; when that's spent, follow YouTube Music's radio and show what it plays.
    if (Q.repeat === 'one' && S.cur) { dbg('repeat one', {}); start(); return; }
    if (Q.index < Q.list.length - 1 || (Q.repeat === 'all' && Q.list.length)) { dbg('ytm moved on, tide next', { vid, title: s.title }); next(true); return; }
    if (isBlocked({ title: s.title, artist: s.artist })) {          // YouTube Music's own pick is blocked: pass it
      if (PL.passed !== vid) { PL.passed = vid; dbg('ytm pick blocked, passed', { vid, title: s.title, artist: s.artist }); const u = Radio.take(); if (u) playYtm(u); else Native.call('ytnext'); }
      return;
    }
    { const u = Radio.take(); if (u && !(S.finding)) { dbg('ytm moved on, autoplay instead', { vid, title: s.title, pick: u.title }); playYtm(u); return; } }
    dbg('ytm moved on, follow', { vid, title: s.title }); adoptPlaying(s); return;
  }
  if (S.playing !== shownPlaying) render.play();
  tick(); link.now();
});
const sameArtist = (a, b) => { const x = low(lead(a || '')).replace(/\s*-\s*topic$/, ''), y = low(lead(b || '')); return !x || !y || x.includes(y) || y.includes(x); };
const trackFrom = (s) => ({ title: s.title, artist: s.artist || '', album: s.album || '', art: hiRes(s.art || ''), duration: +s.duration || 0, videoId: s.video, adopted: true });
/// Follow and show whatever YouTube Music is playing now (its autoplay radio, or a song started on its own page).
function adoptPlaying(s) {
  const t = sharpArt(trackFrom(s));
  S.cur = t; S.expected = s.video; S.playingVideo = s.video; S.startedAt = Date.now(); S.finding = false; S.live = true; PL.odd = 0;
  S.duration = t.duration; S.position = +s.position || 0; S.stamp = Date.now(); S.playing = s.playing !== false;
  const here = Q.list[Q.index];
  if (!here || keyOf(here) !== keyOf(t)) { Q.list = [...Q.list.slice(0, Q.index + 1), t]; Q.index = Q.list.length - 1; Q.origin = Q.origin || { kind: 'radio', name: 'YouTube Music' }; }
  render.bar(); render.panel(); markRows(); lyrics.load(t); remember(t); link.now();
}
/// The video Tide opened turned out to be a different song: show the real one in its place (the list's own entry,
/// e.g. in Liked Songs, is left untouched).
function showTruth(s) {
  const t = sharpArt(trackFrom(s)), was = S.cur;
  S.cur = t; if (Q.list[Q.index]) Q.list[Q.index] = t;
  if (was && D.history[0] && keyOf(D.history[0].t) === keyOf(was) && Date.now() - D.history[0].at < 15 * 60_000) D.history.shift();
  render.bar(); render.panel(); markRows(); lyrics.load(t); remember(t); link.now();
}
Native.on('command', (c) => {
  const a = c && c.action;
  if (a === 'toggle') toggle(); else if (a === 'next') next(); else if (a === 'previous') prev();
  else if (a === 'pause' && S.playing) toggle(); else if (a === 'play' && !S.playing) toggle();
  else if (a === 'seek' && S.cur && isFinite(+c.t)) seek(Math.max(0, +c.t));
  else if (a === 'search' && c.q) { go('search'); setTimeout(() => runSearch(c.q), 50); }
  else if (a === 'playsong' && c.q) { const [title, artist] = String(c.q).split('|'); playList([{ title, artist: artist || '' }], 0); }
  else if ((a === 'playtrack' || a === 'queuetrack') && c.t) {
    // A song picked in Forma's island search: played now, or put next in the queue.
    let t = null; try { t = JSON.parse(c.t); } catch (_) {}
    if (!t || !t.title) return;
    t = { title: String(t.title), artist: String(t.artist || ''), album: String(t.album || ''), art: String(t.art || ''), duration: +t.duration || 0, ...(t.videoId ? { videoId: String(t.videoId) } : {}) };
    if (a === 'playtrack' || !S.cur) playList([t], 0);
    else { Q.list.splice(Q.index + 1, 0, t); render.panel(); render.bar(); if (typeof toast === 'function') toast('Plays next: ' + t.title); }
  }
});

// ---------- Listening, kept ----------
function remember(t) {
  if (D.settings.private) return;   // a private session leaves no trace in history, stats or taste
  const plain = slim(t);
  D.history = [{ t: plain, at: Date.now() }, ...D.history.filter((h, i) => i < 4000 && !(keyOf(h.t) === keyOf(plain) && Date.now() - h.at < 60_000))];
  save(); link.plays(); render.side();
}
const slim = (t) => ({ title: t.title, artist: t.artist || '', album: t.album || '', art: t.art || '', duration: t.duration || 0, ...(t.spotifyId ? { spotifyId: t.spotifyId } : {}), ...(t.videoId ? { videoId: t.videoId } : {}) });
const isLiked = (t) => !!t && D.liked.some((x) => keyOf(x) === keyOf(t));
function like(t) {
  if (!t) return;
  if (isLiked(t)) { D.liked = D.liked.filter((x) => keyOf(x) !== keyOf(t)); toast('Removed from Liked Songs'); }
  else { D.liked.unshift(slim(t)); toast('Added to Liked Songs'); }
  save(); render.side(); render.bar(); if (View.page === 'collection') render.page();
}

// ---------- Collections: what can be played ----------
// ---------- Not interested & Block ----------
// "Don't recommend" keeps a song or artist off Home, the mixes and On Repeat. "Block" is stronger: Tide never plays it,
// not from your queue, not from YouTube Music's autoplay, and it is left out of search.
const credited = (artist) => String(artist || '').split(/\s*(?:,|&|\sfeat\.?\s|\sft\.?\s|\sx\s|\swith\s)\s*/i).map(low).filter(Boolean);
const artistMode = (artist) => { let m = ''; for (const n of credited(artist)) { const h = D.hide.artists[n]; if (h) { if (h.mode === 'block') return 'block'; if (h.mode === 'hide') m = 'hide'; else if (!m) m = 'home'; } } return m; };
const songMode = (t) => (D.hide.songs[keyOf(t)] || {}).mode || '';
const isBlocked = (t) => !!t && !!t.title && !t.allow && (songMode(t) === 'block' || artistMode(t.artist) === 'block');
const isHidden = (t) => !!t && (isBlocked(t) || songMode(t) === 'hide' || artistMode(t.artist) === 'hide');
const shown = (list) => (list || []).filter((t) => !isHidden(t));
// 'Hide from Home' keeps a song or artist off the Home page only: it still shows everywhere else.
const offHome = (t) => !!t && (isHidden(t) || songMode(t) === 'home' || artistMode(t.artist) === 'home');
const homeShown = (list) => (list || []).filter((t) => !offHome(t));
const allKnown = () => { const seen = new Map(); for (const t of [...D.taste.tracks, ...D.liked, ...D.playlists.flatMap((p) => p.tracks), ...D.history.map((h) => h.t)]) { const k = keyOf(t); if (!seen.has(k) || (!seen.get(k).art && t.art)) seen.set(k, t); } return [...seen.values()].filter((t) => !isHidden(t)); };
function mixes() {
  const known = allKnown(), out = [];
  const day = Math.floor(Date.now() / 86_400_000);
  for (const a of D.taste.artists.filter((x) => !artistMode(x.name)).slice(0, 10)) {   // mixes are Home too
    const name = low(a.name);
    const by = known.filter((t) => low(t.artist).includes(name));
    if (by.length < 3) continue;
    // A mix is the artist's songs with songs of the artists heard beside them, freshly shuffled each day.
    const near = known.filter((t) => !low(t.artist).includes(name) && (a.genres || []).some((g) => (artistGenres(t.artist) || []).includes(g)));
    const tracks = [...shuffleArr(by, (day % 97) / 97 + 0.01).slice(0, 18), ...shuffleArr(near, ((day + 3) % 89) / 89 + 0.01).slice(0, 12)];
    out.push({ id: 'mix:' + name, name: a.name + ' Mix', sub: [a.name, ...new Set(near.map((t) => lead(t.artist)))].slice(0, 3).join(', ') + ' and more', art: a.image || by.find((t) => t.art)?.art || '', tracks: shuffleArr(tracks, ((day + 7) % 83) / 83 + 0.01), mix: true });
    if (out.length >= 6) break;
  }
  return out;
}
const artistGenres = (artist) => { const n = low(lead(artist)); return D.taste.artists.find((a) => low(a.name) === n)?.genres; };
function onRepeat() {
  const since = Date.now() - 30 * 86_400_000, counts = new Map();
  for (const h of D.history) if (h.at >= since && !offHome(h.t)) { const k = keyOf(h.t); const c = counts.get(k) || { t: h.t, n: 0 }; c.n++; counts.set(k, c); }
  return [...counts.values()].sort((a, b) => b.n - a.n).filter((c) => c.n >= 2).slice(0, 40).map((c) => c.t);
}
const recent = () => { const seen = new Set(), out = []; for (const h of D.history) { if (offHome(h.t)) continue; const k = keyOf(h.t); if (seen.has(k)) continue; seen.add(k); out.push(h.t); if (out.length >= 30) break; } return out; };
// Blocked songs and artists show up only in search: every other list leaves them out.
function collection(id) { const c = collection0(id); if (c && Array.isArray(c.tracks)) c.tracks = c.tracks.filter((t) => !isBlocked(t)); return c; }
function collection0(id) {
  if (id === 'liked') { const sp = D.liked.filter((t) => t.spotifyId).length; return { id, kind: 'Playlist', name: 'Liked Songs', liked: true, tracks: D.liked, sub: [D.spotify.user?.name, `${D.liked.filter((t) => !isBlocked(t)).length} songs`, sp ? `${sp} from Spotify` : ''].filter(Boolean).join(' · ') }; }
  if (id === 'top') return { id, kind: 'From your Spotify', name: 'Your top songs', tracks: shown(D.taste.tracks), art: shown(D.taste.tracks)[0]?.art, sub: 'What you play most on Spotify' };
  if (id === 'repeat') { const t = onRepeat(); return { id, kind: 'Made for you', name: 'On Repeat', tracks: t, art: t[0]?.art, sub: 'Songs you can’t stop playing' }; }
  if (id === 'recent') return { id, kind: 'History', name: 'Recently played', tracks: recent(), sub: 'What you played in Tide' };
  if (id.startsWith('mix:')) { const m = mixes().find((x) => x.id === id); return m && { ...m, kind: 'Made for you' }; }
  if (id.startsWith('artist:')) {
    const name = id.slice(7), a = D.taste.artists.find((x) => low(x.name) === low(name));
    const tracks = allKnown().filter((t) => low(t.artist).includes(low(name)));
    const plays = D.history.filter((h) => low(h.t.artist).includes(low(name))).length;
    return { id, kind: a ? `Artist · #${a.rank || D.taste.artists.indexOf(a) + 1} in your top artists` : 'Artist', name: a?.name || name, art: (a ? artistPhoto(a) : '') || tracks.find((t) => t.art)?.art, round: true, tracks,
      sub: [(a?.genres || []).slice(0, 3).join(' · '), `${tracks.length} songs in your library`, plays ? `${plays} plays in Tide` : '', a?.followers ? Intl.NumberFormat('en', { notation: 'compact' }).format(a.followers) + ' followers on Spotify' : ''].filter(Boolean).join(' · '), artist: true };
  }
  const p = D.playlists.find((x) => x.id === id);
  return p && { id, kind: p.spotifyId ? 'Playlist · from Spotify' : 'Playlist', name: p.name, art: p.art, tracks: p.tracks, about: p.about || '', sub: [p.owner, `${p.tracks.filter((t) => !isBlocked(t)).length} songs`, p.synced ? 'synced ' + ago(p.synced) : ''].filter(Boolean).join(' · '), playlist: p };
}
const homeList = () => { const r = recent(); return r.length ? r : shown(D.taste.tracks).length ? shown(D.taste.tracks) : shown(D.liked); };

// ---------- Artwork (iTunes Search — no login, like Forma) ----------
const ART = { cache: {}, pending: new Set(), queue: [], running: 0, timer: 0 };
const cleanTitle = (t) => String(t || '').replace(/\s*[\(\[][^)\]]*(official|lyric|audio|video|visuali[sz]er|remaster|explicit|clean|hd|4k|mv)[^)\]]*[\)\]]/gi, '').replace(/\s*[-–]\s*topic$/i, '').trim();
/// A YouTube video frame (letterboxed, often with a channel logo) stands in for a cover until the real album cover is found.
const isFrame = (u) => /i\.ytimg\.com\/vi(_webp)?\//.test(String(u || ''));
function needArt(t) {
  if (!t || (t.art && !isFrame(t.art)) || !t.title) return;
  const k = keyOf(t), hit = ART.cache[k];
  const miss = D.noArt && D.noArt[k]; if (miss && Date.now() - miss < 7 * 86_400_000) return;
  if (hit !== undefined) { if (hit) t.art = hit; return; }
  if (ART.pending.has(k) || ART.queue.length > 80) return;
  ART.pending.add(k); ART.queue.push(t); pumpArt();
}
function purgeLooseArt() {
  if (D.artV === 4) return; D.artV = 4;
  const bad = (x) => x && typeof x.art === 'string' && x.art.includes('mzstatic.com') && (x.art = '');
  [...D.taste.tracks, ...D.liked, ...D.playlists.flatMap((p) => p.tracks), ...D.history.map((h) => h.t), ...Q.list].forEach(bad);
  D.noArt = {}; ART.cache = {}; save();
}
function pumpArt() {
  purgeLooseArt();
  while (ART.running < 4 && ART.queue.length) {
    const t = ART.queue.shift(); ART.running++;
    lookupArt(t.title, t.artist).then((url) => {
      ART.cache[keyOf(t)] = url || '';
      if (url) { t.art = url; const k = keyOf(t); for (const x of [...D.taste.tracks, ...D.liked, ...D.playlists.flatMap((p) => p.tracks), ...D.history.map((h) => h.t), ...Q.list]) if (x && (!x.art || isFrame(x.art)) && keyOf(x) === k) x.art = url; }
      else { D.noArt = D.noArt || {}; D.noArt[keyOf(t)] = Date.now(); const ks = Object.keys(D.noArt); if (ks.length > 800) for (const x of ks.slice(0, 200)) delete D.noArt[x]; }
      save();
    })
      .catch(() => { ART.cache[keyOf(t)] = ''; })
      .finally(() => { ART.running--; ART.pending.delete(keyOf(t)); if (t.art) artLanded(t); pumpArt(); });
  }
}
async function lookupArt(title, artist) {
  const norm = (x) => low(x || '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const plain = (t) => cleanTitle(t).replace(/\s*[(\[]\s*(feat|ft|with|prod)\b[^)\]]*[)\]]/gi, '').replace(/\s+(feat|ft)\.?\s.*$/i, '').trim();
  const full = String(artist || '').split(/\s*(?:&|\sfeat\.?\s|\sft\.?\s|\sx\s)\s*/i)[0].trim(), name = lead(artist);
  const want = norm(plain(title)), wt = new Set(want.split(' ').filter(Boolean));
  // "Tyler, The Creator" is one artist, so the whole name counts as well as its first part.
  const names = [norm(full), norm(name)].filter(Boolean);
  const sameArtist = (a) => { a = norm(a); return !!a && names.some((n) => a.includes(n) || n.includes(a)); };
  const overlap = (x) => { const t = norm(plain(x || '')).split(' ').filter(Boolean); if (!t.length || !wt.size) return 0; return t.filter((w) => wt.has(w)).length / Math.max(t.length, wt.size); };
  let best = null;
  for (const term of [plain(title) + ' ' + full, plain(title) + ' ' + name, title + ' ' + artist, plain(title)]) {
    if (!term.trim()) continue;
    const r = await Native.call('fetch', { url: 'https://itunes.apple.com/search?' + new URLSearchParams({ term, entity: 'song', limit: '25' }).toString() }).catch(() => null);
    if (!r || r.status !== 200) continue;
    try {
      // Only this artist's song counts: the wrong artist's cover is worse than none. Exact title first, then the closest one.
      const rs = (JSON.parse(r.body).results || []).filter((x) => x.artworkUrl100 && sameArtist(x.artistName));
      const exact = rs.find((x) => norm(plain(x.trackName || '')) === want);
      if (exact) return exact.artworkUrl100.replace('100x100bb', '1000x1000bb');
      for (const x of rs) { const o = overlap(x.trackName); if (o >= 0.6 && (!best || o > best.o)) best = { o, x }; }
    } catch (_) { /* keep trying */ }
  }
  return best ? best.x.artworkUrl100.replace('100x100bb', '1000x1000bb') : '';
}
/// A cover arrived: put it into the pictures already drawn for that song (and for its artist, if they had none),
/// without redrawing the page under the pointer. Only the library list and the bar are redrawn, a beat later.
function artLanded(t) {
  const k = keyOf(t), who = low(lead(t.artist));
  const fill = (box) => { const im = box && box.querySelector('img'); if (!box || (im && !isFrame(im.getAttribute('src')))) return; box.classList.remove('frame'); box.innerHTML = `<img src="${esc(t.art)}" alt="" decoding="async">`; box.classList.remove('mosaic'); };
  document.querySelectorAll('[data-k]').forEach((el) => { if (el.dataset.k === k) fill(el.querySelector('.cv')); });
  document.querySelectorAll('[data-aa]').forEach((el) => { if (el.dataset.aa === who) fill(el.querySelector('.cv')); });
  clearTimeout(ART.timer);
  ART.timer = setTimeout(() => { render.side(); if (S.cur && !S.cur.art) needArt(S.cur); render.bar(); if (D.settings.panel) render.panel(); }, 600);
}
function sweepArt(tracks) { (tracks || []).slice(0, 60).forEach(needArt); }
/// An artist's picture when none came from Spotify: a cover from a song of theirs you know.
function artistPhoto(a) {
  if (!a) return '';
  if (a.image) return a.image;
  const hit = allKnown().find((x) => low(x.artist).includes(low(a.name)) && x.art);
  if (hit) return hit.art;
  const any = allKnown().find((x) => low(x.artist).includes(low(a.name)));
  if (any) needArt(any);
  return '';
}

// ---------- Covers ----------
/// The largest picture each service offers for the same image (YouTube Music's small thumbnails, Spotify's 64 and 300 px ones).
function hiRes(url) {
  let u = String(url || '');
  if (!/^https:\/\//.test(u)) return u;
  if (/=w120-h120-/.test(u)) return u;   // a search result's thumbnail: kept small (the song gets its sharp cover when played)
  if (/googleusercontent\.com|ggpht\.com/.test(u)) u = u.replace(/=(w\d+-h\d+|s\d+)[^/]*$/, '=w1000-h1000-l90-rj');
  else if (/mzstatic\.com/.test(u)) u = u.replace(/\/\d+x\d+(bb|cc|sr)?\.(jpg|png|webp)$/, '/1000x1000bb.jpg');
  else if (/i\.ytimg\.com\/vi\//.test(u)) u = u.replace(/\/(default|mqdefault|sddefault|hq720)\.jpg.*$/, '/hqdefault.jpg');
  else if (/i\.scdn\.co\/image\//.test(u)) u = u.replace(/ab67616d0000(4851|1e02)/, 'ab67616d0000b273').replace(/ab6761610000(f178|5174)/, 'ab6761610000e5eb');
  return u;
}
function cover(src, { cls = '', label = '', mosaic = null, liked = false, round = false, gray = false } = {}) {
  if (liked) return `<span class="cv liked ${cls}">${icon('heart', true)}</span>`;
  if (!src && mosaic && mosaic.length >= 4) return `<span class="cv mosaic ${cls}">${mosaic.slice(0, 4).map((m) => `<img src="${esc(hiRes(m))}" alt="" loading="lazy">`).join('')}</span>`;
  if (!src) return `<span class="cv gen ${cls}${round ? ' round' : ''}" style="--hue:${[...String(label || cls)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 11)}">${label ? `<span class="letter">${esc(label.slice(0, 1).toUpperCase())}</span>` : icon('note')}</span>`;
  return `<span class="cv ${cls}${round ? ' round' : ''}${gray ? ' gray' : ''}${isFrame(src) ? ' frame' : ''}"><img src="${esc(hiRes(src))}" alt="" loading="lazy" decoding="async" onerror="if(this.dataset.f){this.remove()}else{this.dataset.f=1;this.src='${esc(src)}'}"></span>`;
}
const mosaicOf = (tracks) => [...new Set(tracks.map((t) => t.art).filter(Boolean))].slice(0, 4);

// ---------- Where you are ----------
const View = { page: 'home', id: null, back: [], fwd: [], query: '', results: null, searching: false, panelTab: 'np' };
function go(page, id = null, { push = true } = {}) {
  if (push && (View.page !== page || View.id !== id)) { View.back.push({ page: View.page, id: View.id }); View.fwd = []; }
  View.page = page; View.id = id; View.visit = (View.visit || 0) + 1; render.page(); render.side(); $('#page').scrollTop = 0;
}
function goBack() { const b = View.back.pop(); if (!b) return; View.fwd.push({ page: View.page, id: View.id }); go(b.page, b.id, { push: false }); }
function goFwd() { const f = View.fwd.pop(); if (!f) return; View.back.push({ page: View.page, id: View.id }); go(f.page, f.id, { push: false }); }

// ---------- Drawing ----------
const render = {
  all() { this.side(); this.page(); this.panel(); this.bar(); },
  side() {
    const lists = [{ id: 'liked', name: 'Liked Songs', sub: `Playlist · ${D.liked.filter((t) => !isBlocked(t)).length} songs`, liked: true }, ...D.playlists.map((p) => ({ id: p.id, name: p.name, sub: `Playlist · ${p.spotifyId ? 'Spotify' : 'Tide'}`, art: p.art || mosaicOf(p.tracks.filter((t) => !isBlocked(t)))[0] }))];
    const artists = D.taste.artists.filter((a) => !/^(hide|block)$/.test(artistMode(a.name))).slice(0, 8).map((a) => ({ id: 'artist:' + a.name, name: a.name, sub: 'Artist', art: artistPhoto(a), round: true }));
    const nav = (page, name, ic) => `<button class="nav${View.page === page ? ' on' : ''}" data-go="${page}">${icon(ic)}<span>${name}</span></button>`;
    $('#side').innerHTML = `<div class="side-block"><div class="brand">${icon('logo')}<b>Tide</b></div>${nav('home', 'Home', 'home')}${nav('search', 'Search', 'search')}${nav('settings', 'Settings', 'sliders')}</div>
      <div class="side-block lib"><div class="lib-head"><span>Your Library</span><button data-act="new-playlist" title="New playlist" aria-label="New playlist">${icon('plus')}</button></div>
      <div class="lib-list">${[...lists, ...artists].map((x) => `<button class="lib-item${View.id === x.id ? ' on' : ''}${Q.origin?.id === x.id && S.playing ? ' playing' : ''}" data-open="${esc(x.id)}" title="${esc(x.name)}">${x.liked ? cover('', { liked: true }) : cover(x.art, { label: x.name, round: x.round })}<div><b>${esc(x.name)}</b><small>${esc(x.sub)}</small></div></button>`).join('')}</div></div>`;
  },
  page() {
    const page = PAGES[View.page] || PAGES.home;
    $('#page').innerHTML = page();
    try { sweepArt(Object.values(lists).flat()); } catch (_) {}
    $('#page').onscroll = () => $('.page-top')?.classList.toggle('solid', $('#page').scrollTop > 40);
    markRows();
    if (View.page === 'search') { const box = $('#q'); if (box && !View.results) box.focus(); }
  },
  panel() {
    $('#app').classList.toggle('no-panel', !D.settings.panel || !S.cur);
    if (!S.cur) { $('#panel').innerHTML = ''; return; }
    const t = S.cur, tab = View.panelTab;
    const upIdx = Q.list.map((_, j) => j).filter((j) => j > Q.index && j <= Q.index + 30 && !isBlocked(Q.list[j])), upcoming = upIdx.map((j) => Q.list[j]);
    const body = tab === 'queue'
      ? `<div class="np-sec" style="margin-top:4px"><b>Now playing</b>${mini(t, Q.index, true)}</div>
         <div class="np-sec"><div class="qhead"><b>Next${Q.origin?.name ? ' from ' + esc(Q.origin.name) : ''}</b>${upcoming.length ? '<span><button data-act="q-clear">Clear</button><button data-act="q-save">Save as playlist</button></span>' : ''}</div>${upcoming.length ? upIdx.map((j) => mini(Q.list[j], j, false, true)).join('') : ''}
           ${S.ytmUp.length ? `<small class="eyebrow" style="display:block;margin:${upcoming.length ? '14px' : '0'} 0 8px">FROM YOUTUBE MUSIC</small>${S.ytmUp.map((x) => `<button class="mini" data-yu="${S.ytmUp.indexOf(x)}">${cover(x.art, { label: x.title })}<div><b>${esc(x.title)}</b><small>${esc(x.artist)}</small></div></button>`).join('')}` : (upcoming.length ? '' : '<span class="muted">Nothing queued yet.</span>')}</div>`
      : `${cover(S.ad ? '' : t.art, { cls: 'big', label: t.title })}
         <div class="np-title"><div><h3>${S.ad ? 'Ad playing' : esc(t.title)}</h3><div class="by">${S.ad ? (S.speeding ? 'Going straight to its end, muted' : 'YouTube Music') : esc(t.artist)}</div></div>
         <button class="icon-btn" data-more="song" data-t="${esc(t.title)}" data-a="${esc(t.artist)}" title="Not interested, block…" style="margin-top:22px;font-size:20px;line-height:1">⋯</button><button class="icon-btn${isLiked(t) ? ' on' : ''}" data-act="like-cur" title="${isLiked(t) ? 'Remove from Liked Songs' : 'Save to Liked Songs'}" style="margin-top:22px">${icon('heart', isLiked(t))}</button></div>
         <div class="lyr" id="lyr">${lyrics.html()}</div>
         ${S.ad ? '' : about(t)}
         ${upcoming.length ? `<div class="np-sec"><b>Next in queue</b>${upIdx.slice(0, 3).map((j) => mini(Q.list[j], j)).join('')}</div>` : ''}`;
    $('#panel').innerHTML = `<div class="np"><div class="np-top"><div class="tabs"><button class="${tab === 'np' ? 'on' : ''}" data-tab="np">Now playing</button><button class="${tab === 'queue' ? 'on' : ''}" data-tab="queue">Queue</button></div>
      <button class="icon-btn" data-act="panel" title="Hide" aria-label="Hide the panel">${icon('close')}</button></div><div class="np-scroll">${body}</div></div>`;
    lyrics.follow(true);
  },
  bar() {
    const t = S.cur; sweepArt([t, ...Q.list.slice(Q.index + 1, Q.index + 3), ...S.ytmUp].filter(Boolean));
    const nextT = Q.list[Q.index + 1] || S.ytmUp[0];
    const left = t ? `${cover(S.ad ? '' : t.art, { label: t.title })}<div class="words"><b>${S.ad ? '<span class="ad-tag">Ad playing</span>' : esc(t.title)}</b><small>${S.ad ? (S.speeding ? 'Sent straight to its end' : 'YouTube Music') : S.finding ? 'Finding on YouTube Music…' : esc(t.artist)}</small></div>
      <button class="icon-btn${isLiked(t) ? ' on' : ''}" data-act="like-cur" title="${isLiked(t) ? 'Remove from Liked Songs' : 'Save to Liked Songs'}">${icon('heart', isLiked(t))}</button>
      <button class="icon-btn" data-act="more-cur" title="More">${icon('ellipsis')}</button>` : (D.history[0] ? (() => {
        // Nothing playing yet: the last song waits in the bar, so Play (or Space) picks up where you left off.
        const l = D.history[0].t;
        return `<div class="resume">${cover(l.art, { label: l.title })}<div class="words"><b>${esc(l.title)}</b><small>Last played · ${esc(l.artist)}</small></div></div>`;
      })() : '');
    $('#bar').innerHTML = `<div class="pb-left">${left}</div>
      <div class="pb-mid"><div class="pb-ctl">
        <button class="icon-btn${Q.shuffle ? ' on' : ''}" data-act="shuffle" title="Shuffle">${icon('shuffle')}</button>
        <button class="icon-btn" data-act="prev" title="Previous">${icon('prev')}</button>
        <button class="pb-play" data-act="toggle" title="${S.playing ? 'Pause' : 'Play'}" aria-label="${S.playing ? 'Pause' : 'Play'}">${icon(S.playing ? 'pause' : 'play')}</button>
        <button class="icon-btn" data-act="next" title="Next">${icon('next')}</button>
        <button class="icon-btn${Q.repeat !== 'off' ? ' on' : ''}" data-act="repeat" title="Repeat: ${Q.repeat}">${icon('repeat')}${Q.repeat === 'one' ? '<small style="position:absolute;font:700 8px var(--mono);margin:0 0 -14px 14px">1</small>' : ''}</button></div>
        <div class="pb-prog"><span id="pos">${S.ad ? '' : clock(posNow())}</span><div class="slider${S.ad ? ' ad' : ''}" id="seek" role="slider" aria-label="Song position"><div class="track"><div class="fill"></div></div><div class="knob"></div></div><span id="dur">${S.ad ? 'Ad' : S.cur && S.duration ? clock(S.duration) : '–:––'}</span></div></div>
      <div class="pb-right">
        ${nextT ? `<button class="next-chip" data-act="skip-to" title="Play “${esc(nextT.title)}” now">${cover(nextT.art, { label: nextT.title })}<div><small>UP NEXT</small><b>${esc(nextT.title)}</b><span>${esc(nextT.artist)}</span></div></button>` : ''}
        <button class="icon-btn${D.settings.panel && View.panelTab === 'np' ? ' on' : ''}" data-act="lyrics" title="Lyrics and now playing">${icon('lyrics')}</button>
        <button class="icon-btn${D.settings.panel && View.panelTab === 'queue' ? ' on' : ''}" data-act="queue" title="Queue">${icon('queue')}</button>
        <button class="icon-btn" data-act="mute" title="Mute" id="volicon">${icon(S.volume === 0 ? 'mute' : 'volume')}</button>
        <div class="slider" id="vol" role="slider" aria-label="Volume"><div class="track"><div class="fill"></div></div><div class="knob"></div></div></div>`;
    this.volume(); tick();
  },
  play() { shownPlaying = S.playing; const b = $('.pb-play'); if (b) { b.innerHTML = icon(S.playing ? 'pause' : 'play'); b.title = S.playing ? 'Pause' : 'Play'; } document.body.classList.toggle('paused', !S.playing); markRows(); },
  volume() { const f = $('#vol .fill'), k = $('#vol .knob'); if (f) { f.style.width = S.volume * 100 + '%'; k.style.left = S.volume * 100 + '%'; } const v = $('#volicon'); if (v) v.innerHTML = icon(S.volume === 0 ? 'mute' : 'volume'); },
};
/// The song's details and its artist, as Spotify shows them beside what plays.
function about(t) {
  const name = lead(t.artist), a = D.taste.artists.find((x) => low(x.name) === low(name));
  const plays = D.history.filter((h) => keyOf(h.t) === keyOf(t)).length;
  const inLists = D.playlists.filter((p) => p.tracks.some((x) => keyOf(x) === keyOf(t))).map((p) => p.name);
  const known = allKnown().filter((x) => low(x.artist).includes(low(name))).length;
  const rows = [['Artist', esc(t.artist)], t.album && ['Album', esc(t.album) + (t.year ? ` <span class="muted">· ${esc(t.year)}</span>` : '')], (t.duration || S.duration) && ['Length', clock(t.duration || S.duration)],
    ['Played in Tide', plays ? `${plays} time${plays === 1 ? '' : 's'}` : 'First time'], isLiked(t) && ['In', 'Liked Songs' + (inLists.length ? ', ' + esc(inLists.slice(0, 2).join(', ')) : '')], !isLiked(t) && inLists.length && ['In', esc(inLists.slice(0, 3).join(', '))],
    Q.origin?.name && ['Playing from', esc(Q.origin.name)]].filter(Boolean);
  return `<div class="np-sec credits"><b>About this song</b>${rows.map(([k, v]) => `<div class="cr"><span>${k}</span><span>${v}</span></div>`).join('')}</div>
    <button class="artist-card" data-open="artist:${esc(a ? a.name : name)}">${cover(a?.image || t.art, { cls: 'ac', label: name })}<div><small>${a ? `#${a.rank || D.taste.artists.indexOf(a) + 1} in your top artists` : 'Artist'}</small><b>${esc(name)}</b>
      <span>${a?.genres?.length ? esc(a.genres.slice(0, 3).join(' · ')) : ''}${a?.followers ? ` · ${Intl.NumberFormat('en', { notation: 'compact' }).format(a.followers)} followers` : ''}</span><span>${known} song${known === 1 ? '' : 's'} in your library</span></div></button>`;
}
const mini = (t, i, cur = false, edit = false) => edit
  ? `<div class="mini qrow" draggable="true" data-qi="${i}" data-qrow role="button" tabindex="0">${cover(t.art, { label: t.title })}<div><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div><span class="qx" data-qx="${i}" role="button" title="Remove from queue" aria-label="Remove from queue">✕</span></div>`
  : `<button class="mini${cur ? ' cur' : ''}" data-qi="${i}">${cover(t.art, { label: t.title })}<div><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div></button>`;
function tick() {
  const p = posNow(), d = S.duration;
  const f = $('#seek .fill'), k = $('#seek .knob');
  if (f && !dragging) { const r = d > 0 ? Math.min(1, p / d) : 0; f.style.width = r * 100 + '%'; k.style.left = r * 100 + '%'; }
  const pos = $('#pos'); if (pos && !dragging) pos.textContent = S.ad ? '' : clock(p);
  const dur = $('#dur'); if (dur) dur.textContent = S.ad ? 'Ad' : S.cur && d ? clock(d) : '–:––';
  lyrics.follow();
}
setInterval(() => { if (S.playing && !document.hidden) tick(); }, 250);
function markRows() {
  const k = S.cur ? keyOf(S.cur) : '';
  document.querySelectorAll('.trow').forEach((r) => { const on = r.dataset.k === k; r.classList.toggle('cur', on); const n = r.querySelector('.n span'); if (n) n.innerHTML = on && S.playing ? '<i class="eq"><i></i><i></i><i></i></i>' : esc(r.dataset.n); });
  document.querySelectorAll('[data-open]').forEach((b) => b.classList.toggle('playing', !!(Q.origin && b.dataset.open === Q.origin.id && S.playing)));
}

// ---------- Pages ----------
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const topBar = (extra = '') => `<div class="page-top"><button class="circle" data-act="back" ${View.back.length ? '' : 'disabled'} aria-label="Back">${icon('back')}</button><button class="circle" data-act="fwd" ${View.fwd.length ? '' : 'disabled'} aria-label="Forward">${icon('fwd')}</button><span style="flex:1"></span>${extra}</div>`;
const card = (open, art, title, sub, { round = false, mix = false, label = '', mosaic = null } = {}) => `<div class="card" data-open="${esc(open)}"${open.startsWith('artist:') ? ` data-aa="${esc(low(lead(open.slice(7))))}"` : ''} role="button" tabindex="0"><div class="cvbox"${mix ? ` style="--hue:${[...String(title)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)}"` : ''}>${open.startsWith('artist:') ? moreBtn('artist', '', open.slice(7)) : ''}${cover(art, { label: label || title, round, gray: mix, mosaic })}${mix ? `<span class="mix-label">${esc(label)}</span><span class="mix-band"></span>` : ''}<button class="fab" data-playc="${esc(open)}" aria-label="Play ${esc(title)}">${icon('play')}</button></div><b>${esc(title)}</b><small>${esc(sub)}</small></div>`;
const coveredCover = (t) => cover(t.art, { label: t.title, cls: 'covered' }).replace(/<\/span>$/, '<span class="veil">⊘</span></span>');
const unseen = (t) => isBlocked(t) && !(View.reveal && View.reveal.has(keyOf(t)));
const moreBtn = (kind, t, a = '') => `<button class="more" data-more="${kind}" data-t="${esc(t || '')}" data-a="${esc(a)}" aria-label="More options" title="Not interested, block…">⋯</button>`;
const songCard = (t, i, list) => `<div class="card" data-song="${i}" data-list="${list}" data-k="${esc(keyOf(t))}" data-t="${esc(t.title)}" data-a="${esc(t.artist)}" role="button" tabindex="0"><div class="cvbox">${moreBtn('song', t.title, t.artist)}${cover(t.art, { label: t.title })}<button class="fab" data-song="${i}" data-list="${list}" aria-label="Play ${esc(t.title)}">${icon('play')}</button></div><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div>`;
const shelf = (title, inner, more = '') => inner ? `<section class="shelf"><div class="shelf-head"><h2>${esc(title)}</h2>${more}</div><div class="row">${inner}</div></section>` : '';
let lists = {};   // song lists a page drew, by name, for clicks
function hiddenList() {
  const rows = [
    ...Object.entries(D.hide.artists).map(([id, h]) => ({ kind: 'artist', id, text: h.name, tag: h.mode })),
    ...Object.entries(D.hide.songs).map(([id, h]) => ({ kind: 'song', id, text: `${h.title} · ${h.artist}`, tag: h.mode, auto: h.auto })),
  ];
  if (!rows.length) return '<p class="muted" style="margin-top:10px">Nothing hidden or blocked.</p>';
  return `<div class="hid">${rows.map((r) => `<div class="hid-row"><span><b>${esc(r.text)}</b><small>${r.kind === 'artist' ? 'Artist' : 'Song'} · ${r.tag === 'block' ? 'blocked' : r.tag === 'home' ? 'hidden from Home only' : r.auto ? 'skipped a lot, not recommended' : 'not recommended'}</small></span><button class="btn ghost small" data-act="unhide" data-kind="${r.kind}" data-id="${esc(r.id)}">${r.tag === 'block' ? 'Unblock' : 'Undo'}</button></div>`).join('')}</div>`;
}
function appearance() {
  const cur = D.settings.theme || 'mono', bg = BG(), cust = D.settings.custom || { bg: '#101418', acc: '#8ab4ff' };
  const sw = (t) => `<button class="sw${cur === t.id ? ' on' : ''}" data-act="theme" data-id="${t.id}" title="${esc(t.name)}" style="--b:${t.bg};--r:${t.raise};--a:${t.acc};--t:${t.text}"><span class="sw-prev"><i></i><i></i><b></b></span><small>${esc(t.name)}</small></button>`;
  const chip = (on, act, attrs, label) => `<button class="chip${on ? ' on' : ''}" data-act="${act}" ${attrs}>${label}</button>`;
  const accNow = D.settings.coverAccent ? '' : (D.settings.accent || '');
  return `<section class="wide"><div class="appear"><h3>Appearance</h3><p>Dark and light palettes, a colour of your own, and a picture behind it all.</p>
    <h4>Theme</h4>
    <div class="swatches">${THEMES.map(sw).join('')}${sw({ id: 'custom', name: 'Custom', bg: cust.bg, raise: paletteOf('custom').raise, acc: cust.acc, text: paletteOf('custom').text })}</div>
    ${cur === 'custom' ? `<div class="pickers"><label>Background <input type="color" data-pick="cbg" value="${esc(cust.bg)}"></label><label>Accent <input type="color" data-pick="cacc" value="${esc(cust.acc)}"></label><span class="muted">Surfaces and text follow your background.</span></div>` : ''}
    <h4>Accent</h4>
    <div class="accents">${ACCENTS.map((c) => `<button class="acc${accNow.toLowerCase() === c ? ' on' : ''}" data-act="accent" data-c="${c}" style="--c:${c}" aria-label="Accent ${c}"></button>`).join('')}
      <label class="acc pick${accNow && !ACCENTS.includes(accNow.toLowerCase()) ? ' on' : ''}" title="Pick a colour"><input type="color" data-pick="acc" value="${esc(accNow || paletteOf(cur).acc)}"></label></div>
    <div class="row-sw"><span>Colour from the cover that’s playing</span><button class="switch${D.settings.coverAccent ? ' on' : ''}" data-act="cover-accent" role="switch" aria-checked="${!!D.settings.coverAccent}"></button></div>
    <h4>Background</h4>
    <div class="chips">${chip(bg.kind === 'none', 'bg-kind', 'data-kind="none"', 'None')}${chip(bg.kind === 'art', 'bg-kind', 'data-kind="art"', 'Cover art')}${chip(bg.kind === 'image', 'bg-kind', 'data-kind="image"', 'Your picture')}</div>
    <div class="grads">${GRADS.map((g) => `<button class="grad${bg.kind === 'gradient' && bg.grad === g.id ? ' on' : ''}" data-act="bg-kind" data-kind="gradient" data-id="${g.id}" title="${esc(g.name)}" style="background:${g.css}"></button>`).join('')}</div>
    ${bg.kind === 'image' ? `<div class="imgpick"><button class="btn ghost small" data-act="bg-file">Choose a picture…</button><span class="muted">or</span><input id="bgurl" class="textin" placeholder="Paste an image link" value="${/^https?:/.test(bg.image) ? esc(bg.image) : ''}"><button class="btn ghost small" data-act="bg-url">Use link</button>${bg.image ? '<span class="thumb" style="background-image:url(&quot;' + (/^data:/.test(bg.image) ? bg.image : esc(bg.image)) + '&quot;)"></span>' : ''}</div>` : ''}
    ${bg.kind === 'art' || bg.kind === 'image' ? `<div class="sliders"><label>Blur <input type="range" min="0" max="60" value="${bg.blur}" data-slide="blur"></label></div>` : ''}
    ${bg.kind !== 'none' ? `<div class="sliders"><label>Panels <input type="range" min="10" max="95" value="${bg.glass}" data-slide="glass"></label></div>` : ''}
    ${bg.kind !== 'none' ? `<div class="sliders"><label>${D.settings.theme && !paletteOf(cur).dark ? 'Fade' : 'Dim'} <input type="range" min="0" max="85" value="${bg.dim}" data-slide="dim"></label></div>` : ''}
    <h4>Headings</h4>
    <div class="chips">${chip((D.settings.font || 'serif') === 'serif', 'font', 'data-id="serif"', 'Serif')}${chip(D.settings.font === 'sans', 'font', 'data-id="sans"', 'Sans')}${chip(D.settings.font === 'mono', 'font', 'data-id="mono"', 'Mono')}</div>
    <input type="file" id="bgfile" accept="image/*" hidden>
  </div></section>
`;
}
/// A chosen picture, shrunk to something sensible and kept inside Tide's own data.
function loadPicture(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('read'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('image'));
      img.onload = () => {
        const k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
const redrawSettings = () => { const p = $('#page'), sc = p ? p.scrollTop : 0; render.page(); if (p) p.scrollTop = sc; };
const PAGES = {
  home() {
    lists = {};
    const name = D.spotify.user?.name ? ', ' + esc(D.spotify.user.name.split(' ')[0]) : '';
    const fresh = !View.homeSnap || View.homeSnap.at !== View.visit;
    if (fresh) View.homeSnap = { at: View.visit, rec: recent() };
    const mx = mixes(), rec = View.homeSnap.rec.filter((t) => !offHome(t)), top = homeShown(D.taste.tracks), rep = onRepeat();
    const pic = (tracks) => tracks.find((t) => t.art)?.art || '';
    const quick = [{ id: 'liked', name: 'Liked Songs', liked: true }, ...(rep.length ? [{ id: 'repeat', name: 'On Repeat', art: pic(rep), tracks: rep }] : []), ...mx.slice(0, 2).map((m) => ({ id: m.id, name: m.name, art: m.art || pic(m.tracks), tracks: m.tracks })), ...D.playlists.slice(0, 6).map((p) => ({ id: p.id, name: p.name, art: p.art, tracks: p.tracks })), ...(top.length ? [{ id: 'top', name: 'Your top songs', art: '', tracks: top }] : [])].slice(0, 8);
    lists.recent = rec; lists.top = top;
    const empty = !D.spotify.access && !D.history.length && !D.liked.length;
    return `<div class="page"><div class="hero-wash"></div>${topBar(D.spotify.syncing ? '<span class="muted" style="font-size:13px">Syncing with Spotify…</span><span class="spinner"></span>' : '')}
      <h1 class="greet" style="position:relative">${greeting()}${name}<em>.</em></h1>
      <div class="quick" style="position:relative">${quick.map((q) => `<button class="qtile" data-open="${esc(q.id)}">${q.liked ? cover('', { liked: true }) : cover(q.art, { label: q.name, mosaic: q.art ? null : mosaicOf(q.tracks || []) })}<span>${esc(q.name)}</span><span class="fab" data-playc="${esc(q.id)}" role="button" aria-label="Play ${esc(q.name)}">${icon('play')}</span></button>`).join('')}</div>
      ${empty ? `<div class="welcome"><div><h3>Tell Tide what you love.</h3><p>Four quick ways, no account needed. Everything plays through YouTube Music, with no ads in the way.</p>
        <div class="taste-ways" style="margin-top:18px">${tasteWay('survey', 'list.bullet', 'Quick survey', 'Genres & artists')}${tasteWay('pick', 'heart', 'Pick songs', 'Tap your favourites')}${tasteWay('paste', 'note', 'Paste a list', 'Or a Spotify link')}${tasteWay('spotify-basic', 'sync', 'Connect Spotify', 'For real album art')}</div></div>
        <div style="display:flex;flex-direction:column;gap:10px"><button class="btn ghost" data-go="search">Search instead</button></div></div>` : ''}
      ${shelf('Made for you', mx.map((m) => card(m.id, m.art, m.name, m.sub, { mix: true, label: m.name.replace(/ Mix$/, '') })).join(''))}
      ${typeof moreShelves === 'function' ? moreShelves() : ''}
      ${shelf('Recently played', rec.slice(0, 14).map((t, i) => songCard(t, i, 'recent')).join(''), rec.length > 14 ? '<button data-open="recent">Show all</button>' : '')}
      ${shelf('Your top songs', top.slice(0, 14).map((t, i) => songCard(t, i, 'top')).join(''), top.length ? '<button data-open="top">Show all</button>' : '')}
      ${shelf('Your playlists', D.playlists.map((p) => card(p.id, p.art, p.name, `${p.tracks.filter((t) => !isBlocked(t)).length} songs${p.owner ? ' · ' + p.owner : ''}`, { mosaic: p.art ? null : mosaicOf(p.tracks) })).join(''))}
      ${shelf('Your artists', D.taste.artists.filter((a) => !artistMode(a.name)).slice(0, 14).map((a) => card('artist:' + a.name, artistPhoto(a), a.name, 'Artist', { round: true })).join(''))}
    </div>`;
  },
  search() {
    lists = {};
    const r = View.results;
    const box = `<label class="search-box">${icon('search')}<input id="q" placeholder="What do you want to hear?" value="${esc(View.query)}" autocomplete="off" spellcheck="false"></label>`;
    let body = '';
    if (View.searching && !r) body = '<div class="empty" style="display:flex;gap:10px;align-items:center"><span class="spinner"></span>Searching YouTube Music…</div>';
    else if (spotifyLink(View.query)) {
      body = `<div class="welcome"><div><h3>A Spotify link.</h3><p>Bring it into your library: Tide finds each song on YouTube Music as it plays.</p></div><button class="btn" data-act="import-link">Import</button></div>`;
    } else if (r) {
      const mine = View.query ? allKnown().filter((t) => low(t.title + ' ' + t.artist).includes(low(View.query))).slice(0, 6) : [];
      lists.found = r; lists.mine = mine;
      body = r.length ? `<div class="results"><div><h2 style="margin-bottom:14px">Top result</h2>${unseen(r[0]) ? `<div class="top-hit blocked">${coveredCover(r[0])}<h3>This song is blocked</h3><small>${esc(lead(r[0].artist))} is on your block list</small><button class="btn ghost small" style="margin-top:12px" data-act="reveal" data-k="${esc(keyOf(r[0]))}">View anyway</button></div>` : `<div class="top-hit" data-song="0" data-list="found" data-k="${esc(keyOf(r[0]))}" role="button" tabindex="0">${cover(r[0].art, { label: r[0].title })}<h3>${esc(r[0].title)}</h3><small>Song · ${esc(r[0].artist)}</small><button class="fab" data-song="0" data-list="found" aria-label="Play">${icon('play')}</button></div>`}</div>
        <div><h2 style="margin-bottom:10px">Songs</h2>${trackRows(r.slice(1, 9), 'found', 1, { album: false })}</div></div>
        ${mine.length ? `<section class="shelf"><div class="shelf-head"><h2>In your library</h2></div>${trackRows(mine, 'mine')}</section>` : ''}
        ${r.length > 9 ? `<section class="shelf"><div class="shelf-head"><h2>More</h2></div>${trackRows(r.slice(9), 'found', 9)}</section>` : ''}` : `<div class="empty">Nothing found for “${esc(View.query)}”.</div>`;
    } else {
      const genres = [...new Set(D.taste.genres.length ? D.taste.genres : ['pop', 'hip hop', 'indie', 'r&b', 'electronic', 'rock', 'lo-fi', 'jazz', 'classical', 'k-pop', 'latin', 'acoustic'])].slice(0, 18);
      const tints = ['#2b2b28', '#1d2326', '#262022', '#22261f', '#2a2420', '#1f2129'];
      body = `<section class="shelf"><div class="shelf-head"><h2>${D.taste.genres.length ? 'Your sounds' : 'Browse'}</h2></div><div class="genres">${genres.map((g, i) => `<button class="genre" style="--g:${tints[i % tints.length]}" data-genre="${esc(g)}">${esc(g.replace(/\b\w/g, (c) => c.toUpperCase()))}</button>`).join('')}</div></section>`;
    }
    return `<div class="page">${topBar()}${box}${body}</div>`;
  },
  collection() {
    lists = {};
    const c = collection(View.id || '');
    if (!c) return `<div class="page">${topBar()}<div class="empty">This isn’t in your library any more.</div></div>`;
    const shown = typeof arrange === 'function' ? arrange(c) : c.tracks;
    lists.c = shown; View.c = c;
    const total = c.tracks.reduce((n, t) => n + (t.duration || 0), 0);
    const mos = c.art ? null : mosaicOf(c.tracks);
    return `<div class="page"><div class="hero-wash"></div>${topBar()}
      <div class="head">${c.liked ? cover('', { liked: true }) : cover(c.art, { label: c.name, round: c.round, mosaic: mos })}<div style="min-width:0"><small class="kind">${esc(c.kind)}</small><h1>${esc(c.name)}</h1>${c.about ? `<p class="about">${esc(c.about)}</p>` : ''}<div class="meta">${esc(c.sub)}${total ? ` · <b>${Math.round(total / 60)} min</b>` : ''}</div></div></div>
      <div class="actions"><button class="fab" data-act="play-c" aria-label="Play">${icon(Q.origin?.id === c.id && S.playing ? 'pause' : 'play')}</button>
        <button class="icon-btn${Q.shuffle ? ' on' : ''}" data-act="shuffle-c" title="Shuffle play">${icon('shuffle')}</button>
        ${c.artist ? `<button class="btn ghost small" data-act="radio" data-q="${esc(c.name)}">${icon('sync')} Find more on YouTube Music</button>` : ''}
        ${c.playlist && !c.playlist.spotifyId ? `<button class="btn ghost small" data-act="rename-playlist">Rename</button><button class="btn ghost small" data-act="delete-playlist">Delete</button>` : ''}${typeof cTools === 'function' ? cTools(c) : ''}</div>
      ${c.tracks.length ? (shown.length ? trackRows(shown, 'c') : '<div class="empty">No songs match.</div>') : `<div class="empty">${c.liked ? 'Songs you like show here. Tap the heart on anything playing.' : 'No songs here yet.'}</div>`}</div>`;
  },
  settings() {
    const sp = D.spotify;
    return `<div class="page">${topBar()}<div class="set"><h1>Settings</h1>
      ${spotifySettings()}
      <section><div><h3>YouTube Music account</h3><p>Sign in to play from your own account (and with Premium, no ads at all). Tide plays everything through it, out of sight.</p></div><button class="btn ghost small" data-act="account">Open YouTube Music</button></section>
      <section><div><h3>Send ads straight to their end</h3><p>An ad jumps to its last moment, muted, and YouTube’s Skip is pressed as soon as it’s offered. YouTube may notice.</p></div><button class="switch${D.settings.fastAds ? ' on' : ''}" data-act="fast-ads" role="switch" aria-checked="${D.settings.fastAds}" aria-label="Send ads straight to their end"></button></section>
      <section><div><h3>Connect with Forma</h3><p>Forma shows what Tide plays in its player bar and island (with its controls), counts it in your listening, and uses your Spotify taste on its Home.</p></div><button class="switch${D.settings.forma ? ' on' : ''}" data-act="forma" role="switch" aria-checked="${D.settings.forma}" aria-label="Connect with Forma"></button></section>
      ${typeof soundSettings === 'function' ? soundSettings() : ''}
      ${typeof plusSettings === 'function' ? plusSettings() : ''}
      ${typeof extrasSettings === 'function' ? extrasSettings() : ''}
      ${appearance()}
      <section class="wide" id="keys"><div><h3>Keyboard shortcuts</h3><div class="keys">
        <span><kbd>Space</kbd> Play / pause</span><span><kbd>←</kbd><kbd>→</kbd> Back / forward 10 s</span><span><kbd>⌘</kbd><kbd>←</kbd><kbd>→</kbd> Previous / next song</span>
        <span><kbd>⌘</kbd><kbd>↑</kbd><kbd>↓</kbd> Volume</span><span><kbd>M</kbd> Mute</span><span><kbd>L</kbd> Like the song</span><span><kbd>/</kbd> or <kbd>⌘</kbd><kbd>F</kbd> Search</span><span><kbd>?</kbd> This list</span>
        <span><kbd>⌘</kbd><kbd>K</kbd> Do anything: commands and your songs</span><span><kbd>F</kbd> Focus view with big lyrics</span><span><kbd>S</kbd> Sleep timer</span><span><kbd>N</kbd><kbd>P</kbd> Next / previous</span><span><kbd>Q</kbd> Queue</span><span><kbd>⌘</kbd><kbd>,</kbd> Settings</span>
        <span>Media keys on your keyboard work too (Ctrl instead of ⌘ on Windows)</span></div></div></section>
      <section class="wide"><div><h3>Hidden &amp; blocked</h3><p>Use the ⋯ on any song or artist (or right-click it). <b>Hide from Home</b> only takes it off the Home page: it still plays in mixes, autoplay, search and your library. <b>Don’t recommend</b> keeps it off your Home and mixes; <b>Block</b> means Tide never plays it, not even from autoplay.</p>
        ${hiddenList()}</div></section>
      <section><div><h3>Your library</h3><p>${D.liked.length} liked songs · ${D.playlists.length} playlists · ${D.taste.artists.length} artists · ${Object.keys(D.resolved).length} songs found on YouTube Music</p></div><button class="btn ghost small" data-act="forget-matches">Find songs again</button></section>
      <section><div><h3>Tide ${esc(Boot.version || '')}</h3><p>Plays through Google’s YouTube Music with your own account. Tide is not made by Spotify or Google.</p></div></section>
    </div></div>`;
  },
};
function spotifySettings() {
  const sp = D.spotify, on = !!(sp.access || sp.refresh) && sp.problem !== 'signed-out', full = sp.mode === 'full' && on;
  const report = (sp.report || []).map((r) => `<span class="pill ${r.ok ? 'ok' : 'bad'}">${r.ok ? '✓' : '✗'} ${esc(r.part)}</span>`).join('');
  const steps = `<details class="adv wide"${sp.problem === 'forbidden' ? ' open' : ''}><summary>${full ? 'Your developer app' : 'Also bring in your liked songs & playlists (one-time setup)'}</summary>
      <p class="note" style="margin:12px 0 0">Reading your <b>library</b> (liked songs, named playlists, top lists) needs a free one-time "app" of your own &mdash; Spotify's rule, and why the one-tap connect above sticks to art and search. A minute, once.</p>
      <ol class="steps">
        <li>Open the <button class="link" data-act="open" data-url="https://developer.spotify.com/dashboard">Spotify Developer Dashboard</button> and choose <b>Create app</b> (any name; tick <b>Web API</b>).</li>
        <li>Add this Redirect URI, then Save: <code>http://127.0.0.1:43827/callback</code> <button class="btn ghost small" data-act="copy" data-text="http://127.0.0.1:43827/callback">Copy</button></li>
        <li>In the app's <b>Settings &rsaquo; User Management</b>, add your name and your Spotify account's email. <span class="muted">This is the "403" fix &mdash; Spotify only lets accounts listed here read the library.</span></li>
        <li>Paste the app's <b>Client ID</b>: <span class="field" style="margin-top:8px"><input id="cid" placeholder="Client ID" value="${esc(sp.clientId)}" spellcheck="false">${Boot.formaClientId ? '<button class="btn ghost small" data-act="use-forma-id">Use Forma’s</button>' : ''}<button class="btn small" data-act="connect">${full ? 'Reconnect' : 'Connect'}</button></span></li>
      </ol></details>`;
  return `<section><div><h3>Spotify</h3><p>${on
      ? `Connected${sp.user?.name ? ' as <b>' + esc(sp.user.name) + '</b>' : ''}${full ? '' : ' for search and artwork'}. ${full ? (sp.lastSync ? 'Last synced ' + ago(sp.lastSync) + '. ' : '') : 'Your Home comes from what you play here and in Forma. '}Tide only reads &mdash; it never changes your Spotify.`
      : 'Connect in one tap for real album art and better search &mdash; nothing to set up, and it can’t hit a 403. Or build your taste the ways below.'}</p>
      ${report ? `<div class="pills">${report}</div>` : ''}
      ${sp.problem === 'forbidden' ? `<p class="warn">Spotify refused part of the sync (403): your app doesn’t list your account yet. Add it under <b>User Management</b> (step 3 below), then Sync again.</p>` : ''}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">${on
      ? `${full ? `<button class="btn small" data-act="sync" ${sp.syncing ? 'disabled' : ''}>${sp.syncing ? 'Syncing…' : 'Sync now'}</button>` : ''}<button class="btn ghost small" data-act="disconnect">Disconnect</button>`
      : `<button class="btn" data-act="connect-basic">Connect Spotify</button>`}</div>
    ${steps}</section>
    <section class="wide"><div><h3>Build your taste</h3><p>Four ways to tell Tide what you love. Mix and match &mdash; everything feeds your Home.</p>
      <div class="taste-ways">
        ${tasteWay('survey', 'list.bullet', 'Take a quick survey', 'Pick a few genres and artists')}
        ${tasteWay('pick', 'heart', 'Choose songs you love', 'Search and tap your favourites')}
        ${tasteWay('paste', 'note', 'Paste a list or link', 'From Apple Music, YouTube, anywhere &mdash; or a Spotify/playlist link')}
        ${tasteWay('forma', 'water.waves', 'Use what you play in Forma', D.forma.plays.length ? `${D.forma.plays.length} plays brought over` : 'Plays you make in Forma land here')}
      </div></div></section>`;
}
const tasteWay = (act, ic, title, sub) => `<button class="taste-way" data-act="taste-${act}"><span class="tw-ic">${icon(ic)}</span><b>${esc(title)}</b><small>${sub}</small></button>`;
function trackRows(tracks, list, offset = 0, { album = true } = {}) {
  return `<div class="tracks"><div class="thead"><span style="text-align:right">#</span><span>Title</span><span class="al">${album ? 'Album' : ''}</span><span></span><span style="text-align:right">${icon('note')}</span></div>
    ${tracks.map((t, i) => unseen(t) ? `<div class="trow blocked" data-n="${i + 1}"><span class="n"><span>${i + 1}</span></span>
      <span class="t">${coveredCover(t)}<div><b>This song is blocked</b><small>${esc(lead(t.artist))} is on your block list</small></div></span><span class="al"></span><span></span>
      <span class="d"><button class="btn ghost small" data-act="reveal" data-k="${esc(keyOf(t))}">View anyway</button></span></div>` : `<div class="trow" data-song="${i + offset}" data-list="${list}" data-k="${esc(keyOf(t))}" data-t="${esc(t.title)}" data-a="${esc(t.artist)}" data-n="${i + 1}" role="button" tabindex="0">
      <span class="n"><span>${i + 1}</span><span class="pi">${icon('play')}</span></span>
      <span class="t">${cover(t.art, { label: t.title })}<div><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div></span>
      <span class="al">${album ? esc(t.album || '') : ''}</span>
      <button class="icon-btn lk${isLiked(t) ? ' on' : ''}" data-like="${i + offset}" data-list="${list}" aria-label="Like">${icon('heart', isLiked(t))}</button>
      <span class="d"><button class="more-i" data-more="song" data-t="${esc(t.title)}" data-a="${esc(t.artist)}" aria-label="More options" title="Not interested, block…">⋯</button>${t.duration ? clock(t.duration) : ''}</span></div>`).join('')}</div>`;
}

// ---------- Build your taste: survey, pick songs, paste a list ----------
// A small self-contained modal (Tide's own; app.js has no sheet framework). Its own click/input handlers.
const Modal = {
  el: null, state: null, draw: null, acts: {}, ins: {},
  open({ className = '', state = {}, render, acts = {}, ins = {} }) {
    this.close();
    this.state = state; this.draw = render; this.acts = acts; this.ins = ins;
    const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal ${className}"></div>`;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) return this.close(); const t = e.target.closest('[data-a]'); if (t && this.acts[t.dataset.a]) { e.preventDefault(); this.acts[t.dataset.a](t, e); } });
    wrap.addEventListener('input', (e) => { const k = e.target.dataset.in; if (k && this.ins[k]) this.ins[k](e.target.value, e.target); });
    this._esc = (e) => { if (e.key === 'Escape') this.close(); };
    document.addEventListener('keydown', this._esc);
    document.body.appendChild(wrap); this.el = wrap; this.render();
    const f = wrap.querySelector('[autofocus],input'); if (f) f.focus();
    return this;
  },
  render() { if (this.el) this.el.querySelector('.modal').innerHTML = `<button class="modal-x" data-a="x" aria-label="Close">${icon('close')}</button>` + this.draw(this.state); },
  close() { if (this.onClose) { const f = this.onClose; this.onClose = null; f(); } if (this._esc) { document.removeEventListener('keydown', this._esc); this._esc = null; } if (this.el) { this.el.remove(); this.el = null; } },
};

const GENRES = ['Pop', 'Hip hop', 'R&B', 'Indie', 'Rock', 'Electronic', 'Lo-fi', 'Jazz', 'Classical', 'K-pop', 'Latin', 'Country', 'Metal', 'Folk', 'Soul', 'Punk', 'Afrobeats', 'Ambient', 'Bollywood', 'Reggae'];

/// Finds a song on YouTube Music and adds it to your library (used by the survey and paste-a-list).
async function seedSong(title, artist) {
  const words = [title, artist].filter(Boolean).join(' ');
  if (!words) return false;
  const found = await Native.call('search', { q: words }).catch(() => []);
  const t = (Array.isArray(found) ? found : [])[0];
  if (!t) return false;
  if (!isLiked(t)) D.liked.unshift(slim({ ...t, art: hiRes(t.art || '') }));
  return true;
}
function rememberTaste(detail) { D.taste.from = detail; rebuildTasteFromListening(); save(); render.all(); enrichFromSpotify(); }

function openSurvey() {
  const st = { step: 0, genres: new Set(), artists: [], q: '', hits: [] };
  const draw = (st) => {
    const chip = (name, on, a) => `<button class="chip${on ? ' on' : ''}" data-a="${a}" data-v="${esc(name)}">${esc(name)}</button>`;
    if (st.step === 0) return `<div class="ts"><h2>What do you listen to?</h2><p class="muted">Pick a few genres — as many as you like.</p>
      <div class="chips big">${GENRES.map((g) => chip(g, st.genres.has(g), 'g')).join('')}</div>
      <div class="ts-foot"><span class="muted">${st.genres.size} chosen</span><button class="btn" data-a="next" ${st.genres.size ? '' : 'disabled'}>Next</button></div></div>`;
    return `<div class="ts"><h2>Artists you love</h2><p class="muted">Add a few. Type to search.</p>
      <label class="search-box" style="height:44px">${icon('search')}<input data-in="q" value="${esc(st.q)}" placeholder="Search artists" autocomplete="off" autofocus></label>
      ${st.artists.length ? `<div class="chips" style="margin-top:12px">${st.artists.map((a) => `<button class="chip on" data-a="un" data-v="${esc(a)}">${esc(a)} ×</button>`).join('')}</div>` : ''}
      ${st.hits.length ? `<div class="pick-grid" style="margin-top:14px">${st.hits.map((h) => `<button class="pick-cell" data-a="pick" data-v="${esc(h.name)}">${cover(h.image, { round: true, label: h.name })}<b>${esc(h.name)}</b></button>`).join('')}</div>` : ''}
      <div class="ts-foot"><button class="btn ghost" data-a="back">Back</button><button class="btn" data-a="done" ${st.artists.length || st.genres.size ? '' : 'disabled'}>Build my Home</button></div></div>`;
  };
  let turn = 0;
  Modal.open({ className: 'taste', state: st, render: draw, ins: {
    q: async (v) => { st.q = v; const mine = ++turn; const r = Spotify.canSearch() ? await Spotify.search(v, 'artist', 8).catch(() => []) : (await Native.call('search', { q: v }).catch(() => [])).slice(0, 8).map((t) => ({ name: lead(t.artist), image: t.art })); if (mine !== turn) return; st.hits = (r || []).filter((x) => x.name).filter((x, i, arr) => arr.findIndex((y) => low(y.name) === low(x.name)) === i); Modal.render(); },
  }, acts: {
    x: () => Modal.close(),
    g: (el) => { st.genres.has(el.dataset.v) ? st.genres.delete(el.dataset.v) : st.genres.add(el.dataset.v); Modal.render(); },
    next: () => { st.step = 1; Modal.render(); },
    back: () => { st.step = 0; Modal.render(); },
    pick: (el) => { if (!st.artists.includes(el.dataset.v)) st.artists.push(el.dataset.v); st.q = ''; st.hits = []; Modal.render(); },
    un: (el) => { st.artists = st.artists.filter((x) => x !== el.dataset.v); Modal.render(); },
    done: async () => {
      Modal.close();
      D.taste.genres = [...new Set([...[...st.genres].map((g) => g.toLowerCase()), ...D.taste.genres])].slice(0, 18);
      const prev = new Map(D.taste.artists.map((x) => [low(x.name), x]));
      st.artists.forEach((n, i) => { if (!prev.has(low(n))) prev.set(low(n), { name: n, image: '', genres: [], rank: i + 1, songs: 0 }); });
      D.taste.artists = [...prev.values()];
      toast('Building your Home…');
      let n = 0; for (const name of st.artists.slice(0, 8)) if (await seedSong(name, '')) n++;
      rememberTaste('survey');
      toast(n ? `Added ${n} songs to get you started` : 'Your Home is ready');
    },
  } });
}

function openPick() {
  const st = { q: '', hits: [], added: 0 };
  let turn = 0;
  const draw = (st) => `<div class="ts"><h2>Choose songs you love</h2><p class="muted">Search and tap to add. ${st.added ? `<b>${st.added} added</b>` : ''}</p>
      <label class="search-box" style="height:46px">${icon('search')}<input data-in="q" value="${esc(st.q)}" placeholder="Search for a song" autocomplete="off" autofocus></label>
      <div class="pick-grid songs" style="margin-top:16px">${(st.hits || []).map((t, i) => `<button class="pick-cell song${isLiked(t) ? ' on' : ''}" data-a="add" data-i="${i}">${cover(t.art, { label: t.title })}<b>${esc(t.title)}</b><small>${esc(t.artist)}</small><span class="tick">${icon('heart', true)}</span></button>`).join('')}</div>
      <div class="ts-foot"><span class="muted">${D.liked.length} in Liked Songs</span><button class="btn" data-a="done">Done</button></div></div>`;
  Modal.open({ className: 'taste', state: st, render: draw, ins: {
    q: async (v) => { st.q = v; const mine = ++turn; const r = await Native.call('search', { q: v }).catch(() => []); if (mine !== turn) return; st.hits = (r || []).slice(0, 12); Modal.render(); },
  }, acts: {
    x: () => Modal.close(),
    add: (el) => { const t = st.hits[+el.dataset.i]; if (!t) return; if (isLiked(t)) D.liked = D.liked.filter((x) => keyOf(x) !== keyOf(t)); else { D.liked.unshift(slim({ ...t, art: hiRes(t.art || '') })); st.added++; } save(); Modal.render(); },
    done: () => { Modal.close(); rememberTaste(D.taste.from === 'spotify' ? 'spotify' : 'picks'); toast('Saved to your library'); },
  } });
}

function openPaste() {
  const st = { text: '', busy: false };
  const draw = (st) => `<div class="ts"><h2>Paste a list or link</h2><p class="muted">One song or artist per line — from Apple Music, YouTube, Google, anywhere. Or paste a Spotify playlist or album link.</p>
      <textarea class="paste-box" data-in="t" placeholder="Blinding Lights - The Weeknd&#10;SZA&#10;https://open.spotify.com/playlist/...">${esc(st.text)}</textarea>
      <div class="ts-foot"><span class="muted">${st.busy ? 'Finding on YouTube Music…' : (st.text.trim() ? st.text.trim().split(/\n+/).filter(Boolean).length + ' lines' : '')}</span><button class="btn" data-a="go" ${st.busy ? 'disabled' : ''}>Add to my library</button></div></div>`;
  Modal.open({ className: 'taste', state: st, render: draw, ins: { t: (v) => { st.text = v; const foot = Modal.el && Modal.el.querySelector('.ts-foot .muted'); if (foot && !st.busy) foot.textContent = st.text.trim() ? st.text.trim().split(/\n+/).filter(Boolean).length + ' lines' : ''; } }, acts: {
    x: () => Modal.close(),
    go: async () => {
      if (spotifyLink(st.text.trim())) { const txt = st.text.trim(); Modal.close(); await importLink(txt); return; }
      const lines = st.text.split(/\n+/).map((l) => l.trim()).filter(Boolean).slice(0, 200);
      if (!lines.length) return;
      st.busy = true; Modal.render();
      const tracks = [];
      let n = 0;
      for (const line of lines) {
        const spl = line.split(/\s[-–—•|]\s/);
        const title = spl[0].trim(), artist = (spl[1] || '').trim();
        const found = await Native.call('search', { q: line }).catch(() => []);
        const t = (Array.isArray(found) ? found : [])[0];
        tracks.push(t ? slim({ ...t, art: hiRes(t.art || '') }) : { title, artist, album: '', art: '', duration: 0 });
        if (t) n++;
      }
      const pl = { id: 'tide:' + uid(), name: `Imported ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })}`, art: '', imported: true, tracks };
      D.playlists.unshift(pl);
      Modal.close(); rememberTaste(D.taste.from === 'spotify' ? 'spotify' : 'listening');
      go('collection', pl.id); toast(`Added ${tracks.length} songs (${n} matched)`);
    },
  } });
}

// ---------- Search ----------
let searchTimer = 0, searchTurn = 0;
async function runSearch(q) {
  View.query = q = String(q || '').trim();
  if (spotifyLink(q)) { View.results = null; View.searching = false; render.page(); return; }
  if (!q) { View.results = null; View.searching = false; render.page(); return; }
  const turn = ++searchTurn;
  View.searching = true; View.results = null; View.reveal = new Set(); render.page();
  const found = await Native.call('search', { q }).catch(() => []);
  if (turn !== searchTurn) return;
  View.searching = false; View.results = Array.isArray(found) ? found : [];
  render.page(); const box = $('#q'); if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
}

// ---------- Lyrics (LRCLIB) ----------
const lyrics = {
  key: '', lines: [], plain: '', state: 'idle', active: -1,
  async load(t) {
    const key = keyOf(t); if (key === this.key) return;
    this.key = key; this.lines = []; this.plain = ''; this.state = 'loading'; this.active = -1; this.draw();
    const q = (o) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
    const title = t.title.replace(/\s*[([](official|lyric|audio|video|visuali[sz]er|remaster)[^)\]]*[)\]]/gi, '').trim();
    const tries = [
      'https://lrclib.net/api/get?' + q({ track_name: title, artist_name: lead(t.artist), album_name: t.album, duration: t.duration ? Math.round(t.duration) : '' }),
      'https://lrclib.net/api/search?' + q({ track_name: title, artist_name: lead(t.artist) }),
      'https://lrclib.net/api/search?' + q({ q: title + ' ' + lead(t.artist) }),
    ];
    let rec = null;
    for (const url of tries) {
      const res = await Native.call('fetch', { url }).catch(() => null);
      if (this.key !== key) return;
      if (!res || res.status !== 200) continue;
      let data; try { data = JSON.parse(res.body); } catch { continue; }
      const list = Array.isArray(data) ? data : [data];
      rec = list.find((r) => r && r.syncedLyrics) || list.find((r) => r && (r.plainLyrics || r.instrumental));
      if (rec) break;
    }
    if (this.key !== key) return;
    if (!rec) { this.state = 'none'; this.draw(); return; }
    if (rec.instrumental) { this.state = 'instrumental'; this.draw(); return; }
    if (rec.syncedLyrics) {
      this.lines = rec.syncedLyrics.split('\n').map((l) => { const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/); return m ? { t: +m[1] * 60 + +m[2], text: m[3].trim() } : null; }).filter(Boolean);
      this.state = 'synced';
    } else { this.plain = rec.plainLyrics || ''; this.state = 'plain'; }
    this.draw();
  },
  html() {
    if (S.ad) return '<b>Lyrics</b><span class="none">Back after the ad.</span>';
    if (this.state === 'loading') return '<b>Lyrics</b><span class="none">Finding lyrics…</span>';
    if (this.state === 'none') return '<b>Lyrics</b><span class="none">No lyrics found for this song.</span>';
    if (this.state === 'instrumental') return '<b>Lyrics</b><span class="none">♪ Instrumental</span>';
    if (this.state === 'plain') return '<b>Lyrics</b>' + this.plain.split('\n').map((l) => `<p>${esc(l) || '&nbsp;'}</p>`).join('');
    return '<b>Lyrics</b>' + this.lines.map((l, i) => `<p data-l="${i}" data-t="${l.t}">${esc(l.text) || '♪'}</p>`).join('');
  },
  draw() { const box = $('#lyr'); if (!box) return; box.className = 'lyr' + (this.state === 'plain' ? ' plain' : ''); box.innerHTML = this.html(); this.active = -1; this.follow(true); },
  follow(force = false) {
    if (this.state !== 'synced') return;
    const box = $('#lyr'); if (!box) return;
    const p = posNow() + 0.25; let a = -1;
    for (let i = 0; i < this.lines.length; i++) { if (this.lines[i].t <= p) a = i; else break; }
    if (a === this.active && !force) return;
    this.active = a;
    box.querySelectorAll('p').forEach((el, i) => { el.classList.toggle('on', i === a); el.classList.toggle('past', i < a); });
    const el = box.querySelector(`p[data-l="${a}"]`);
    if (el) box.scrollTop = el.offsetTop - box.clientHeight * 0.35;
  },
};

// ---------- Spotify ----------
const Spotify = {
  scopes: 'user-top-read user-library-read playlist-read-private playlist-read-collaborative user-read-private user-read-recently-played',
  redirect: 'http://127.0.0.1:43827/callback',
  async connectBasic() { return this._connect(''); },
  async connect() { return this._connect(this.scopes); },
  async _connect(scope) {
    const id = ($('#cid')?.value || D.spotify.clientId || Boot.formaClientId || '').trim();
    if (!/^[0-9a-f]{32}$/i.test(id)) { toast('Paste your Spotify app’s Client ID first'); $('#cid')?.focus(); return; }
    D.spotify.clientId = id; save();
    const verifier = Array.from(crypto.getRandomValues(new Uint8Array(48)), (b) => ('0' + b.toString(16)).slice(-2)).join('');
    const challenge = b64url(await sha256(verifier));
    const state = uid() + uid();
    const url = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: this.redirect, code_challenge_method: 'S256', code_challenge: challenge, ...(scope ? { scope } : {}), state }).toString();
    toast('Finish signing in to Spotify in your browser');
    let code;
    try { code = await Native.call('spotifyCode', { url, state }); } catch (e) { toast('Spotify sign-in didn’t finish'); return; }
    const res = await this.post({ grant_type: 'authorization_code', code, redirect_uri: this.redirect, client_id: id, code_verifier: verifier });
    if (!res) { toast('Spotify didn’t accept the sign-in. Check the Client ID and redirect URI.'); return; }
    D.spotify.mode = scope ? 'full' : 'basic'; this.keep(res); save();
    if (scope) await this.sync(true);
    else { toast('Spotify connected for search and artwork'); try { const me = await this.get('/me'); D.spotify.user = { name: me.display_name || me.id }; save(); } catch { /* basic token can't read /me on some apps */ } D.spotify.enriched = 0; enrichFromSpotify(); render.all(); }
  },
  async post(form) {
    const r = await Native.call('fetch', { url: 'https://accounts.spotify.com/api/token', method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString() }).catch(() => null);
    if (!r || r.status !== 200) return null;
    try { return JSON.parse(r.body); } catch { return null; }
  },
  keep(t) { D.spotify.access = t.access_token; if (t.refresh_token) D.spotify.refresh = t.refresh_token; D.spotify.expires = Date.now() + (t.expires_in || 3600) * 1000 - 60_000; save(); },
  async token() {
    if (D.spotify.access && Date.now() < D.spotify.expires) return D.spotify.access;
    if (!D.spotify.refresh) return '';
    const t = await this.post({ grant_type: 'refresh_token', refresh_token: D.spotify.refresh, client_id: D.spotify.clientId });
    if (!t) return '';
    this.keep(t); return D.spotify.access;
  },
  async get(path) {
    for (let tries = 0; tries < 3; tries++) {
      const token = await this.token(); if (!token) throw new Error('signed out');
      const r = await Native.call('fetch', { url: path.startsWith('http') ? path : 'https://api.spotify.com/v1' + path, headers: { Authorization: 'Bearer ' + token } }).catch(() => null);
      if (!r) throw new Error('offline');
      if (r.status === 401) { D.spotify.expires = 0; continue; }
      if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 2000 * (tries + 1))); continue; }
      if (r.status === 403) throw new Error('403: ' + ((() => { try { return JSON.parse(r.body).error.message; } catch { return 'forbidden'; } })()));
      if (r.status !== 200) throw new Error('spotify ' + r.status);
      return JSON.parse(r.body);
    }
    throw new Error('spotify busy');
  },
  canSearch() { return !!(D.spotify.access || D.spotify.refresh) && D.spotify.problem !== 'signed-out'; },
  async search(q, type, limit = 10) {
    const r = await this.get(`/search?q=${encodeURIComponent(q)}&type=${type}&limit=${limit}`);
    if (type === 'artist') return (r.artists?.items || []).map((a) => ({ name: a.name, image: (a.images || [])[0]?.url || '', genres: a.genres || [], id: a.id, followers: a.followers?.total || 0 }));
    return (r.tracks?.items || []).map((t) => this.track(t));
  },
  async pages(path, limit) { const out = []; let url = path; while (url && out.length < limit) { const page = await this.get(url); out.push(...(page.items || [])); url = page.next; } return out.slice(0, limit); },
  track(t) { return t && t.name ? { artistIds: (t.artists || []).map((a) => a.id).filter(Boolean), title: t.name, artist: (t.artists || []).map((a) => a.name).join(', '), album: t.album?.name || '', art: (t.album?.images || [])[0]?.url || '', duration: (t.duration_ms || 0) / 1000, spotifyId: t.id, year: String(t.album?.release_date || '').slice(0, 4) } : null; },
  async sync(loud = false) {
    if (!D.spotify.refresh && !D.spotify.access) return;
    if (D.spotify.syncing) return;
    D.spotify.syncing = true; D.spotify.problem = ''; D.spotify.report = []; render.page();
    const report = (part, ok, detail = '') => D.spotify.report.push({ part, ok, detail });
    // Each part is fetched on its own, so one Spotify refuses doesn't stop the rest.
    const part = async (name, run) => { try { await run(); report(name, true); return true; } catch (e) { report(name, false, e.message); if (/403/.test(e.message) && !D.spotify.problem) D.spotify.problem = 'forbidden'; if (/signed out/.test(e.message)) D.spotify.problem = 'signed-out'; return false; } };
    try {
      await part('Your account', async () => { const me = await this.get('/me'); D.spotify.user = { name: me.display_name || me.id, id: me.id, image: (me.images || [])[0]?.url || '', product: me.product || '' }; });
      await part('Top artists', async () => {
        const artists = await this.get('/me/top/artists?limit=40&time_range=medium_term');
        const genreCount = new Map();
        D.taste.artists = (artists.items || []).map((a, rank) => { (a.genres || []).forEach((g) => genreCount.set(g, (genreCount.get(g) || 0) + 1)); return { name: a.name, image: (a.images || [])[0]?.url || '', genres: a.genres || [], id: a.id, rank: rank + 1, followers: a.followers?.total || 0 }; });
        D.taste.genres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g).slice(0, 18);
      });
      await part('Top songs', async () => {
        const longT = await this.get('/me/top/tracks?limit=50&time_range=medium_term');
        const shortT = await this.get('/me/top/tracks?limit=30&time_range=short_term');
        const seen = new Set();
        D.taste.tracks = [...(shortT.items || []), ...(longT.items || [])].map((t) => this.track(t)).filter((t) => t && !seen.has(keyOf(t)) && seen.add(keyOf(t)));
      });
      if (loud && !D.spotify.problem) toast('Got your taste. Bringing over your library…');
      await part('Liked songs', async () => {
        const liked = await this.pages('/me/tracks?limit=50', 1500);
        const likedTracks = liked.map((i) => ({ ...this.track(i.track), added: Date.parse(i.added_at) || 0 })).filter((t) => t.title);
        const mine = D.liked.filter((t) => !t.spotifyId), seenL = new Set(mine.map(keyOf));
        D.liked = [...mine, ...likedTracks.filter((t) => !seenL.has(keyOf(t)) && seenL.add(keyOf(t)))];
      });
      await part('Playlists', async () => {
        const lists = await this.pages('/me/playlists?limit=50', 80);
        const kept = D.playlists.filter((p) => !p.spotifyId || p.imported);
        const fromSpotify = [];
        for (const p of lists) {
          if (!p || !p.id) continue;
          const before = D.playlists.find((x) => x.spotifyId === p.id);
          let tracks = before?.tracks || [];
          // Unchanged since last time (Spotify's snapshot): kept as it is.
          if (!before || before.snapshot !== p.snapshot_id) {
            try { tracks = (await this.pages(`/playlists/${p.id}/tracks?limit=100&fields=next,items(added_at,track(name,id,duration_ms,artists(name),album(name,images,release_date)))`, 500)).map((i) => i.track && ({ ...this.track(i.track), added: Date.parse(i.added_at) || 0 })).filter((t) => t && t.title); }
            catch { if (!tracks.length) tracks = (await importLink('https://open.spotify.com/playlist/' + p.id, { quiet: true }).catch(() => null))?.tracks || []; }
          }
          fromSpotify.push({ id: 'sp:' + p.id, spotifyId: p.id, snapshot: p.snapshot_id, name: p.name, about: stripTags(p.description || ''), art: (p.images || [])[0]?.url || '', owner: p.owner?.display_name || '', tracks, synced: Date.now() });
        }
        D.playlists = [...kept.filter((k) => !fromSpotify.some((f) => f.spotifyId === k.spotifyId)), ...fromSpotify];
      });
      // Spotify didn't share its "top" lists: your taste is worked out from your liked songs and playlists instead.
      if (!D.spotify.report.find((r) => r.part === 'Top artists')?.ok) await part('Your taste (from your library)', () => this.tasteFromLibrary());
      if (!D.spotify.report.find((r) => r.part === 'Top songs')?.ok) { const seen = new Set(); D.taste.tracks = [...D.liked.slice(0, 40), ...D.playlists.flatMap((p) => p.tracks).slice(0, 200)].filter((t) => !seen.has(keyOf(t)) && seen.add(keyOf(t))).slice(0, 50); }
      const okParts = D.spotify.report.filter((r) => r.ok).length;
      if (okParts) { D.taste.updated = D.spotify.lastSync = Date.now(); link.taste(); }
      save();
      if (D.spotify.problem === 'forbidden') { toast('Spotify said no (403). Settings shows the one-minute fix.'); if (loud) go('settings'); }
      else if (loud) toast(`Synced: ${D.liked.length} liked songs, ${D.playlists.filter((p) => p.spotifyId).length} playlists, ${D.taste.artists.length} artists`);
    } finally {
      if (D.spotify.problem === 'signed-out') { D.spotify.access = ''; D.spotify.refresh = ''; toast('Spotify signed you out. Connect again in Settings.'); }
      D.spotify.syncing = false; save(); render.all();
    }
  },
  async tasteFromLibrary() {
    const counts = new Map();
    for (const t of [...D.liked, ...D.playlists.flatMap((p) => p.tracks)]) {
      const name = lead(t.artist); if (!name) continue;
      const c = counts.get(low(name)) || { name, n: 0, id: (t.artistIds || [])[0] || '' }; c.n++; if (!c.id && t.artistIds?.[0]) c.id = t.artistIds[0]; counts.set(low(name), c);
    }
    const top = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 40);
    const ids = top.map((a) => a.id).filter(Boolean).slice(0, 50);
    const found = new Map();
    if (ids.length) { const r = await this.get('/artists?ids=' + ids.join(',')).catch(() => null); for (const a of r?.artists || []) if (a) found.set(a.id, a); }
    const genreCount = new Map();
    D.taste.artists = top.map((a, i) => { const f = found.get(a.id); (f?.genres || []).forEach((g) => genreCount.set(g, (genreCount.get(g) || 0) + 1)); return { name: a.name, id: a.id, image: (f?.images || [])[0]?.url || '', genres: f?.genres || [], rank: i + 1, songs: a.n }; });
    D.taste.genres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g).slice(0, 18);
  },
  disconnect() { D.spotify = { ...fresh().spotify, clientId: D.spotify.clientId }; save(); render.all(); toast('Disconnected from Spotify. Your library stays in Tide.'); },
};
const stripTags = (h) => String(h).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').trim();

// ---------- Spotify playlists by link (no sign-in) ----------
/// Reads a public Spotify playlist, album or song from its link, the way Spotify's own embedded player does, so
/// nothing needs signing in. Spotify's embedded player lists up to about a hundred songs.
function spotifyLink(text) { const m = String(text || '').match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track)\/([A-Za-z0-9]{10,40})|spotify:(playlist|album|track):([A-Za-z0-9]{10,40})/); return m ? { kind: m[1] || m[3], id: m[2] || m[4] } : null; }
function findList(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12) return null;
  if (Array.isArray(node.trackList) && node.trackList.length) return node;
  for (const v of Object.values(node)) { const f = findList(v, depth + 1); if (f) return f; }
  return null;
}
async function importLink(text, { quiet = false } = {}) {
  const l = spotifyLink(text);
  if (!l) { if (!quiet) toast('That isn’t a Spotify link'); return null; }
  const r = await Native.call('fetch', { url: `https://open.spotify.com/embed/${l.kind}/${l.id}` }).catch(() => null);
  if (!r || r.status !== 200) { if (!quiet) toast('Spotify didn’t share that one (is it public?)'); return null; }
  const m = r.body.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  let data = null; try { data = JSON.parse(m[1]); } catch { /* not the page we know */ }
  const entity = findList(data);
  if (!entity) { if (!quiet) toast('Couldn’t read that Spotify page'); return null; }
  const pics = (entity.coverArt?.sources || entity.visualIdentity?.image || []).slice().sort((a, b) => (b.width || 0) - (a.width || 0));
  const art = pics[0]?.url || '';
  const tracks = entity.trackList.map((t) => ({ title: stripTags(t.title || ''), artist: stripTags(t.subtitle || '').replace(/\u00a0/g, ' '), album: l.kind === 'album' ? entity.name || entity.title || '' : '', art: l.kind === 'album' ? art : '', duration: (t.duration || 0) / 1000, spotifyId: String(t.uri || '').split(':').pop() || undefined })).filter((t) => t.title);
  const list = { id: 'sp:' + l.id, spotifyId: l.id, imported: true, name: entity.name || entity.title || 'Spotify playlist', about: stripTags(entity.subtitle || ''), art, owner: stripTags(entity.subtitle || ''), tracks, synced: Date.now() };
  if (!quiet) {
    D.playlists = [list, ...D.playlists.filter((p) => p.spotifyId !== l.id)];
    save(); render.side(); go('collection', list.id); toast(`Added “${list.name}”: ${tracks.length} songs`);
  }
  return list;
}

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sha256(text) {
  const data = new TextEncoder().encode(text);
  if (crypto.subtle && crypto.subtle.digest) { try { return await crypto.subtle.digest('SHA-256', data); } catch { /* fall through */ } }
  // A small SHA-256 for pages where the browser's own isn't offered.
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const l = data.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n); m.set(data); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(n - 4, l * 8); dv.setUint32(n - 8, Math.floor(l / 2 ** 29));
  const w = new Uint32Array(64), r = (x, s) => (x >>> s) | (x << (32 - s));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  const out = new DataView(new ArrayBuffer(32)); H.forEach((v, i) => out.setUint32(i * 4, v >>> 0)); return out.buffer;
}

// ---------- Forma: the listening history it already keeps ----------
// Forma records everything you play (Spotify included). Tide reads it and builds your Home from it: your taste,
// without any Spotify sign-in. No app running is needed — Tide reads the file Forma last wrote.
async function pullForma() {
  const got = await Native.call('formaData').catch(() => null);
  if (!got || !Array.isArray(got.plays) || !got.plays.length) return;
  // Newest first, deduped by song, as Tide history entries (kept apart from Tide's own plays by the 'forma' mark).
  const plays = got.plays.map((p) => ({ t: { title: p.title, artist: p.artist || '', album: p.album || '', art: hiRes(p.art || ''), duration: p.duration || 0 }, at: +new Date(p.at) || Date.now(), forma: true })).filter((h) => h.t.title);
  D.forma.plays = plays; D.forma.seen = Date.now();
  rebuildTasteFromListening();
  save(); render.all();
  enrichFromSpotify();
}
// Your taste, from everything Tide and Forma know you've played (used until a full Spotify sync fills it in).
function rebuildTasteFromListening() {
  if (D.taste.from === 'spotify') return;
  const all = [...D.history, ...D.forma.plays];
  const songs = new Map(), artists = new Map();
  for (const h of all) {
    const sk = keyOf(h.t); const sc = songs.get(sk) || { t: h.t, n: 0 }; sc.n++; if (!sc.t.art && h.t.art) sc.t = h.t; songs.set(sk, sc);
    const name = lead(h.t.artist); if (!name) continue;
    const ak = low(name); const ac = artists.get(ak) || { name, n: 0, art: '' }; ac.n++; if (!ac.art && h.t.art) ac.art = h.t.art; artists.set(ak, ac);
  }
  D.taste.tracks = [...songs.values()].sort((a, b) => b.n - a.n).slice(0, 50).map((c) => c.t);
  const prev = new Map(D.taste.artists.map((a) => [low(a.name), a]));
  D.taste.artists = [...artists.values()].sort((a, b) => b.n - a.n).slice(0, 30).map((c, i) => { const was = prev.get(low(c.name)) || {}; return { name: c.name, image: was.image || c.art, genres: was.genres || [], id: was.id || '', rank: i + 1, followers: was.followers || 0, songs: c.n }; });
  D.taste.from = 'listening'; D.taste.updated = Date.now();
}
/// Fills in artist images, genres and followers for your top artists from Spotify's public catalog (the no-sign-in way),
/// so the taste taken from listening looks as rich as a full sync. Never touches your Spotify library, so it can't 403.
async function enrichFromSpotify() {
  if (!Spotify.canSearch() || D.taste.from === 'spotify') return;
  if (Date.now() - D.spotify.enriched < 3600_000) return;
  const need = D.taste.artists.filter((a) => !a.image || !a.genres.length).slice(0, 20);
  for (const a of need) {
    try {
      const r = await Spotify.search(a.name, 'artist', 1);
      const hit = (r || [])[0];
      if (hit && low(hit.name) === low(a.name)) { a.image = a.image || hit.image || ''; a.genres = hit.genres || a.genres; a.id = hit.id; a.followers = hit.followers || 0; }
    } catch (e) { if (/403|signed out/.test(e.message)) break; }
  }
  D.spotify.enriched = Date.now(); save(); render.all();
}

// ---------- Forma: send what Tide plays ----------
let nowTimer = 0, lastNow = '';
// Tide inside Forma (Music ▸ Tide): Forma's own player bar stands in for Tide's, so what plays is always told to it.
const EMBED = document.documentElement.dataset.host === 'forma';
const link = {
  now() {
    if (!D.settings.forma && !EMBED) return;
    clearTimeout(nowTimer);
    nowTimer = setTimeout(() => {
      const t = S.cur, n = Q.list[Q.index + 1];
      const data = t ? { app: 'Tide', title: S.ad ? 'Ad playing' : t.title, artist: S.ad ? 'YouTube Music' : t.artist, album: t.album || '', art: S.ad ? '' : t.art || '', playing: S.playing, ad: S.ad,
        position: posNow(), duration: S.duration, at: Date.now(), next: n ? { title: n.title, artist: n.artist, art: n.art || '' } : null,
        liked: isLiked(t), shuffle: !!Q.shuffle, repeat: Q.repeat, volume: S.volume } : { app: 'Tide', title: '', playing: false, at: Date.now() };
      const key = JSON.stringify({ ...data, position: Math.round(data.position || 0), at: 0 });
      if (key === lastNow) return; lastNow = key;
      Native.call('link', { kind: 'now', data }).catch(() => {});
    }, 300);
    Native.call('nowplaying', { title: S.cur ? (S.ad ? 'Ad playing' : S.cur.title) : '', artist: S.cur ? S.cur.artist : '', playing: !!S.playing }).catch(() => {});
  },
  plays() { if (D.settings.forma) Native.call('link', { kind: 'plays', data: D.history.slice(0, 300).map((h) => ({ ...h.t, at: h.at })) }).catch(() => {}); },
  taste() { if (D.settings.forma) Native.call('link', { kind: 'taste', data: { artists: D.taste.artists.map((a) => ({ name: a.name, image: a.image, genres: a.genres })), tracks: D.taste.tracks.slice(0, 50), genres: D.taste.genres, updated: D.taste.updated } }).catch(() => {}); },
};
setInterval(() => { if (S.playing) link.now(); }, 5000);

// ---------- The cover's colour ----------
// ---------- Themes, accents, backgrounds ----------
// A palette: surfaces (bg → raise-2), text tones and an accent. `dark` false makes a light theme.
const pal = (id, name, dark, bg, base, raise, raise2, text, dim, faint, acc) => ({ id, name, dark, bg, base, raise, raise2, text, dim, faint, acc });
const THEMES = [
  pal('glass', 'Liquid Glass', 1, '#0a0b1a', '#12142a', '#1b1e3a', '#262a4d', '#ffffff', '#c3c8e6', '#7f86ad', '#ffffff'),
  pal('mono', 'Monochrome', 1, '#070707', '#0c0c0c', '#141414', '#1b1b1b', '#f3f3f0', '#a3a39e', '#66665f', '#e9e7e1'),
  pal('obsidian', 'Obsidian', 1, '#000000', '#000000', '#0d0d0d', '#171717', '#ffffff', '#9a9a9a', '#5a5a5a', '#ffffff'),
  pal('graphite', 'Graphite', 1, '#0e0f11', '#141618', '#1c1f22', '#24282c', '#f0f1f2', '#a0a4a9', '#666b71', '#e6e8ea'),
  pal('nocturne', 'Nocturne', 1, '#05070e', '#0a0e18', '#121828', '#1a2236', '#eef1fa', '#9aa3c0', '#5d6485', '#cdd7ff'),
  pal('ocean', 'Ocean', 1, '#04090d', '#08121a', '#0f1c28', '#162736', '#e8f3f8', '#93b2c4', '#567488', '#7fd4f2'),
  pal('forest', 'Forest', 1, '#060b08', '#0b120d', '#121c15', '#1a281e', '#e9f2ea', '#9bb3a0', '#5b7261', '#9fe3b0'),
  pal('terminal', 'Terminal', 1, '#020a04', '#04100a', '#08180e', '#0d2214', '#b8ffc9', '#5fbf7a', '#2f7a45', '#39ff6a'),
  pal('dusk', 'Dusk', 1, '#09060e', '#100b18', '#19122a', '#231a38', '#f1ecfa', '#ab9fc6', '#6d6188', '#c9a8ff'),
  pal('cyber', 'Neon', 1, '#0a0612', '#100a1c', '#1a1030', '#241644', '#f4eaff', '#b9a2d9', '#7a5fa0', '#ff2bd6'),
  pal('rose', 'Rosé', 1, '#0d0609', '#150b10', '#201118', '#2c1822', '#fbeff3', '#c4a0ad', '#84606d', '#ff9db8'),
  pal('ember', 'Ember', 1, '#0d0705', '#150c08', '#201310', '#2d1c16', '#fbefe9', '#c4a698', '#85685a', '#ff9a62'),
  pal('sunset', 'Sunset', 1, '#0e0709', '#170d10', '#251317', '#34191d', '#ffeee6', '#d1a79a', '#8f6458', '#ff7a59'),
  pal('sepia', 'Warm', 1, '#0b0806', '#120e0a', '#1c1611', '#261d16', '#f5ede3', '#baa894', '#7c6b58', '#f0d9bd'),
  pal('gruvbox', 'Gruvbox', 1, '#1a1816', '#282828', '#32302f', '#3c3836', '#ebdbb2', '#bdae93', '#7c6f64', '#fabd2f'),
  pal('tokyo', 'Tokyo Night', 1, '#14151f', '#1a1b26', '#24283b', '#2f3549', '#c0caf5', '#8089b3', '#565f89', '#7aa2f7'),
  pal('nord', 'Nord', 1, '#242933', '#2e3440', '#3b4252', '#434c5e', '#eceff4', '#aab3c5', '#7b88a1', '#88c0d0'),
  pal('dracula', 'Dracula', 1, '#1e1f29', '#282a36', '#343746', '#3e4154', '#f8f8f2', '#b0b4cc', '#6272a4', '#bd93f9'),
  pal('solar', 'Solarized', 1, '#00212b', '#002b36', '#073642', '#0e4452', '#eee8d5', '#93a1a1', '#657b83', '#2aa198'),
  pal('paper', 'Paper', 0, '#eceae4', '#ffffff', '#f4f2ee', '#eae7e0', '#16150f', '#5f5d55', '#908d83', '#1a1a17'),
  pal('sand', 'Sand', 0, '#e8e0d0', '#f6f0e4', '#eee6d6', '#e3d9c6', '#2a2417', '#6f654f', '#a09580', '#8a5a1c'),
  pal('sky', 'Sky', 0, '#dfe9f3', '#f4f8fc', '#e9f0f8', '#dce6f1', '#101a26', '#526478', '#8ea0b3', '#1f6fd1'),
  pal('mint', 'Mint', 0, '#dcebe3', '#f2f9f5', '#e5f1ea', '#d8e8df', '#0f2118', '#4f6b5c', '#8aa596', '#1f9d62'),
  pal('lavender', 'Lavender', 0, '#e6e1f2', '#f6f3fc', '#ece7f7', '#e0daf0', '#1a1530', '#5b5278', '#968fb0', '#6a4fd1'),
  pal('blossom', 'Blossom', 0, '#f3e4e8', '#fcf3f5', '#f6e8ec', '#efdbe1', '#2a1219', '#7a525e', '#b08d98', '#d1457a'),
];
const hex2 = (h) => { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgb2 = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mixc = (a, b, t) => { const x = hex2(a), y = hex2(b); return rgb2(x.map((v, i) => v + (y[i] - v) * t)); };
const lumOf = (h) => { const [r, g, b] = hex2(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
/// A palette from just a background and an accent colour: surfaces step away from the background, text follows its brightness.
function customPalette() {
  const c = D.settings.custom || { bg: '#101418', acc: '#8ab4ff' }, dark = lumOf(c.bg) < 0.5;
  const text = dark ? '#f3f3f0' : '#16150f', toward = dark ? '#ffffff' : '#000000';
  return { id: 'custom', name: 'Custom', dark, bg: c.bg, base: dark ? mixc(c.bg, '#ffffff', 0.04) : mixc(c.bg, '#ffffff', 0.55), raise: mixc(c.bg, toward, dark ? 0.08 : 0.03), raise2: mixc(c.bg, toward, dark ? 0.13 : 0.07), text, dim: mixc(text, c.bg, 0.38), faint: mixc(text, c.bg, 0.66), acc: c.acc };
}
const paletteOf = (id) => id === 'custom' ? customPalette() : (THEMES.find((t) => t.id === id) || THEMES[0]);
const ACCENTS = ['#e9e7e1', '#ff6b6b', '#ff9a62', '#ffd166', '#9fe3b0', '#4ade80', '#5eead4', '#7fd4f2', '#6ea8ff', '#a78bfa', '#ff7ac8'];
const GRADS = [
  { id: 'aurora', name: 'Aurora', css: 'radial-gradient(60% 55% at 15% 15%, #19c39a 0%, transparent 70%), radial-gradient(55% 60% at 90% 25%, #7a3cff 0%, transparent 70%), radial-gradient(70% 60% at 50% 105%, #1673c9 0%, transparent 70%), #07101c' },
  { id: 'dusk', name: 'Dusk', css: 'linear-gradient(160deg, #4a1a99 0%, #b8359a 50%, #ff7a6b 100%)' },
  { id: 'ocean', name: 'Deep sea', css: 'linear-gradient(180deg, #04283f 0%, #0a6a99 55%, #19c4d4 100%)' },
  { id: 'ember', name: 'Ember', css: 'radial-gradient(70% 70% at 85% 95%, #ff5a2a 0%, transparent 70%), radial-gradient(60% 60% at 10% 5%, #b0201f 0%, transparent 70%), #2a0907' },
  { id: 'forest', name: 'Forest', css: 'linear-gradient(170deg, #06301c 0%, #16723f 55%, #62c27a 100%)' },
  { id: 'candy', name: 'Candy', css: 'linear-gradient(135deg, #ff8fa3 0%, #ffc2a8 40%, #8ec5ff 100%)' },
  { id: 'mono', name: 'Haze', css: 'radial-gradient(80% 60% at 50% 0%, #8a8a8a 0%, transparent 70%), #161616' },
  { id: 'peach', name: 'Peach', css: 'linear-gradient(160deg, #ffe3b8 0%, #ff9f8a 100%)' },
];
const BG = () => ({ kind: 'none', grad: 'aurora', image: '', blur: 0, dim: 20, glass: 42, ...(D.settings.bg || {}) });
function applyTheme() {
  const t = paletteOf(D.settings.theme || 'mono'), root = document.documentElement, st = root.style;
  const acc = accOff() ? (t.dark ? '#d6d6d6' : '#3b3b3b') : !D.settings.coverAccent && D.settings.accent ? D.settings.accent : t.acc;
  const alpha = (c, a) => { const [r, g, b] = hex2(c); return `rgba(${r}, ${g}, ${b}, ${a})`; };
  const vars = { '--bg': t.bg, '--base': t.base, '--raise': t.raise, '--raise-2': t.raise2, '--text': t.text, '--dim': t.dim, '--faint': t.faint, '--acc': acc, '--acc-soft': alpha(acc, t.dark ? 0.15 : 0.12),
    '--line': t.dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)', '--line-2': t.dark ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.16)' };
  for (const [k, v] of Object.entries(vars)) st.setProperty(k, v);
  root.dataset.theme = ''; root.classList.toggle('light', !t.dark); root.classList.toggle('liquid', t.id === 'glass');
  st.setProperty('color-scheme', t.dark ? 'dark' : 'light');
  st.setProperty('--serif', { sans: 'var(--sans)', mono: 'var(--mono)' }[D.settings.font] || "'Instrument Serif', 'New York', Georgia, serif");
  accFor = '';
  if (!accOff() && (D.settings.coverAccent || D.settings.accent) && lastCover) accent(lastCover);
  paintBackdrop();
}
/// The picture behind everything: a gradient, the playing cover (blurred), or a photo of your own. Panels turn to frosted glass over it.
function paintBackdrop() {
  const root = document.documentElement, bg = BG();
  let el = document.getElementById('backdrop');
  if (!el) { el = document.createElement('div'); el.id = 'backdrop'; document.body.prepend(el); }
  let image = '', blur = bg.blur, dim = bg.dim;
  if (bg.kind === 'gradient') { const g = GRADS.find((x) => x.id === bg.grad) || GRADS[0]; image = g.css.replace(/,\s*(#[0-9a-f]{3,8})$/i, ', linear-gradient($1, $1)'); }
  else if (bg.kind === 'image' && bg.image) image = /^data:/.test(bg.image) ? `url("${bg.image}")` : `url("${String(bg.image).replace(/"/g, '%22')}")`;
  else if (bg.kind === 'art' && lastCover) image = `url("${hiRes(lastCover).replace(/"/g, '%22')}")`;
  const liquid = root.classList.contains('liquid');
  if (liquid && !image) { // Liquid Glass always has something to refract: the playing cover, or a slow aurora
    if (lastCover) { image = `url("${hiRes(lastCover).replace(/"/g, '%22')}")`; blur = 70; dim = 22; }
    else { const g = GRADS[0]; image = g.css.replace(/,\s*(#[0-9a-f]{3,8})$/i, ', linear-gradient($1, $1)'); blur = 0; dim = 10; }
  }
  const on = !!image;
  root.classList.toggle('has-bg', on);
  el.style.backgroundImage = image; el.style.opacity = on ? '1' : '0';
  el.style.setProperty('--bg-blur', (bg.kind === 'gradient' ? 0 : blur) + 'px');
  { const [r, g, b] = hex2(paletteOf(D.settings.theme || 'mono').base); root.style.setProperty('--glass', `rgba(${r}, ${g}, ${b}, ${(bg.glass ?? 42) / 100})`); }
  const light = root.classList.contains('light');
  el.style.setProperty('--bg-dim', String((dim || 0) / 100)); el.style.setProperty('--bg-dim-rgb', light ? '255,255,255' : '0,0,0');
}
let accFor = '', lastCover = '';
const accOff = () => !!(D.studio && D.studio.acc === 'off');
/// A colour from a cover, deepened and softened so it reads as an accent, not as a glare: mid lightness, moderate saturation.
function mutedTone(r, g, b, dark) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0, s = 0, l = (mx + mn) / 2;
  if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
  s = Math.min(0.62, Math.max(0.34, s * 0.9)); l = dark ? 0.56 : 0.42;
  const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
function accent(src) {
  if (!src) return; const coverChanged = lastCover !== src; lastCover = src; if (coverChanged && (BG().kind === 'art' || document.documentElement.classList.contains('liquid'))) paintBackdrop();
  const own = !D.settings.coverAccent && D.settings.accent;   // a chosen accent still takes a little of the cover's colour
  if (accOff() || (!D.settings.coverAccent && !own) || src === accFor) return; accFor = src;
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
      const d = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); const w = (mx - mn) / 255 + 0.05; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w; }
      let [R, G, B] = mutedTone(r / n, g / n, b / n, !document.documentElement.classList.contains('light'));
      if (own) { const [or, og, ob] = hex2(D.settings.accent); R = or * 0.72 + R * 0.28; G = og * 0.72 + G * 0.28; B = ob * 0.72 + B * 0.28; }
      document.documentElement.style.setProperty('--acc', `rgb(${R | 0}, ${G | 0}, ${B | 0})`);
      document.documentElement.style.setProperty('--acc-soft', `rgba(${R | 0}, ${G | 0}, ${B | 0}, 0.22)`);
    } catch { /* a cover that can't be read keeps the quiet white */ }
  };
  img.src = hiRes(src);
}

const copy = (text) => Native.call('copy', { text }).then(() => toast('Copied')).catch(() => { try { navigator.clipboard.writeText(text); toast('Copied'); } catch { toast(text); } });

// ---------- Toast ----------
let toastTimer = 0;
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200); }

// ---------- The ⋯ menu: not interested, block ----------
function closeMenu() { const m = $('#ctx'); if (m) m.remove(); }
function openMenu(items, x, y) {
  closeMenu();
  const m = document.createElement('div'); m.id = 'ctx'; m.className = 'ctx'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => it.sep ? '<hr>' : `<button role="menuitem" data-ci="${i}"${it.danger ? ' class="danger"' : ''}>${esc(it.label)}</button>`).join('');
  document.body.appendChild(m); m._items = items;
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
}
/// Set how a song or an artist is treated: '' (normal), 'hide' (don't recommend) or 'block' (never play).
function setHide(kind, who, mode) {
  if (kind === 'artist') {
    const n = low(lead(who)); if (!n) return;
    if (mode) D.hide.artists[n] = { name: lead(who), mode }; else delete D.hide.artists[n];
  } else {
    const k = keyOf(who);
    if (mode) D.hide.songs[k] = { title: who.title, artist: lead(who.artist), mode }; else delete D.hide.songs[k];
  }
  save();
  if (View.homeSnap) View.homeSnap.rec = recent();
  const page = $('#page'), sc = page ? page.scrollTop : 0;
  render.page(); render.side(); if (page) page.scrollTop = sc; render.bar(); render.panel();
  const name = kind === 'artist' ? lead(who) : '“' + who.title + '”';
  toast(mode === 'block' ? `Blocked ${name}. Tide won’t play ${kind === 'artist' ? 'their songs' : 'it'}.` : mode === 'hide' ? `Won’t recommend ${name} any more` : mode === 'home' ? `${name} is off your Home page` : `${name} is back`);
  if (S.cur && isBlocked(S.cur)) next();
}
const findTrack = (title, artist) => {
  const k = keyOf({ title, artist });
  const pools = [S.cur, ...Q.list, ...(View.results || []), ...Object.values(lists).flat(), ...D.history.map((h) => h.t), ...D.liked, ...D.taste.tracks, ...D.playlists.flatMap((p) => p.tracks)];
  const hit = pools.find((x) => x && x.title && keyOf(x) === k);
  const { allow, adopted, ...rest } = hit || { title, artist };
  return rest;
};
function addToPlaylist(p, t) {
  if (p.tracks.some((x) => keyOf(x) === keyOf(t))) { toast(`Already in ${p.name}`); return; }
  p.tracks.push({ ...t }); save(); render.side(); if (View.page === 'collection' && View.id === p.id) render.page(); toast(`Added to ${p.name}`);
}
function playlistItems(t) {
  const locals = D.playlists.filter((p) => !p.spotifyId).slice(0, 8);
  return [
    { label: 'New playlist with this song', run: () => { const p = { id: 'tide:' + uid(), name: `My Playlist #${D.playlists.filter((x) => !x.spotifyId).length + 1}`, art: '', tracks: [{ ...t }] }; D.playlists.unshift(p); save(); render.side(); toast(`Created ${p.name}`); } },
    ...locals.map((p) => ({ label: (p.tracks.some((x) => keyOf(x) === keyOf(t)) ? '✓ ' : '') + p.name, run: () => addToPlaylist(p, t) })),
  ];
}
function menuItems(kind, title, artist) {
  const a = lead(artist), items = [];
  const art = artistMode(a) ;
  const artistItems = () => [
    art === 'home' ? { label: `Show ${a} on Home again`, run: () => setHide('artist', a, '') } : (art === '' ? { label: `Hide ${a} from Home`, run: () => setHide('artist', a, 'home') } : null),
    art === 'hide' ? { label: `Recommend ${a} again`, run: () => setHide('artist', a, '') } : art !== 'block' ? { label: `Don’t recommend ${a}`, run: () => setHide('artist', a, 'hide') } : null,
    art === 'block' ? { label: `Unblock ${a}`, run: () => setHide('artist', a, '') } : { label: `Block ${a}…never play`, danger: true, run: () => setHide('artist', a, 'block') },
  ].filter(Boolean);
  if (kind === 'song') {
    const t = { title, artist }, sm = songMode(t);
    if (sm !== 'block' && !isBlocked(t)) {
      const full = () => findTrack(title, artist);
      items.push({ label: 'Play next', run: () => playNext(full()) }, { label: 'Add to queue', run: () => addToQueue(full()) },
        { label: 'Start radio', run: () => { playList([full()], 0, { id: 'radio', name: 'Radio' }, { shuffle: false }); toast(`Radio from “${title}”`); } },
        { label: 'Add to playlist…', run: (x, y) => openMenu(playlistItems(full()), x, y) },
        ...(typeof moreSongItems === 'function' ? moreSongItems(full()) : []), { sep: true });
    }
    items.push(sm === 'home' ? { label: 'Show this song on Home again', run: () => setHide('song', t, '') } : sm === '' && !isHidden(t) ? { label: 'Hide from Home', run: () => setHide('song', t, 'home') } : null);
    items.push(sm === 'hide' ? { label: 'Recommend this song again', run: () => setHide('song', t, '') } : sm !== 'block' ? { label: 'Not interested in this song', run: () => setHide('song', t, 'hide') } : null);
    items.push(sm === 'block' ? { label: 'Unblock this song', run: () => setHide('song', t, '') } : { label: 'Block this song', danger: true, run: () => setHide('song', t, 'block') });
    if (a) { items.push({ sep: true }); items.push(...artistItems()); }
  } else items.push(...artistItems());
  return items.filter(Boolean).map((x) => x.label ? { ...x, label: x.label.replace('…never play', '') } : x);
}
document.addEventListener('click', (e) => {
  const ci = e.target.closest('#ctx [data-ci]');
  if (ci) { const m = $('#ctx'), it = m && m._items[+ci.dataset.ci], r = m ? m.getBoundingClientRect() : { left: 0, top: 0 }; closeMenu(); e.stopImmediatePropagation(); e.preventDefault(); if (it && it.run) it.run(r.left, r.top); return; }
  const more = e.target.closest('[data-more]');
  if (more) {
    e.stopImmediatePropagation(); e.preventDefault();
    const r = more.getBoundingClientRect();
    openMenu(menuItems(more.dataset.more, more.dataset.t, more.dataset.a), r.left, r.bottom + 4);
    return;
  }
  if (!e.target.closest('#ctx')) closeMenu();
}, true);
document.addEventListener('contextmenu', (e) => {
  const song = e.target.closest('[data-song][data-t]'), art = e.target.closest('[data-open^="artist:"]');
  if (song && song.dataset.t) { e.preventDefault(); openMenu(menuItems('song', song.dataset.t, song.dataset.a), e.clientX, e.clientY); }
  else if (art) { e.preventDefault(); openMenu(menuItems('artist', '', art.dataset.open.slice(7)), e.clientX, e.clientY); }
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'bgfile' && t.files && t.files[0]) {
    try { const url = await loadPicture(t.files[0]); D.settings.bg = { ...BG(), kind: 'image', image: url }; save(); paintBackdrop(); redrawSettings(); toast('Background set'); }
    catch { toast('That picture couldn’t be opened'); }
  } else if (t.dataset && t.dataset.pick) redrawSettings();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
// Drag a song in the queue to a new place.
let qDrag = -1;
document.addEventListener('dragstart', (e) => { const r = e.target.closest && e.target.closest('[data-qrow]'); if (!r) return; qDrag = +r.dataset.qi; try { e.dataTransfer.setData('text/plain', 'queue'); e.dataTransfer.effectAllowed = 'move'; } catch (_) {} r.classList.add('dragging'); });
document.addEventListener('dragover', (e) => { const r = e.target.closest && e.target.closest('[data-qrow]'); if (!r || qDrag < 0) return; e.preventDefault(); document.querySelectorAll('.qrow.over').forEach((x) => x !== r && x.classList.remove('over')); r.classList.add('over'); });
document.addEventListener('drop', (e) => {
  const r = e.target.closest && e.target.closest('[data-qrow]'); if (!r || qDrag < 0) return; e.preventDefault();
  const to = +r.dataset.qi, from = qDrag; qDrag = -1;
  if (from !== to && from > Q.index && to > Q.index) { const [x] = Q.list.splice(from, 1); Q.list.splice(to, 0, x); }
  render.panel(); render.bar();
});
document.addEventListener('dragend', () => { qDrag = -1; document.querySelectorAll('.qrow.dragging,.qrow.over').forEach((x) => x.classList.remove('dragging', 'over')); });
window.addEventListener('blur', closeMenu);

// ---------- Clicks, keys, dragging ----------
const listFor = (name) => lists[name] || [];
document.addEventListener('click', (e) => {
  const el = (s) => e.target.closest(s);
  let b;
  if ((b = el('[data-like]'))) { e.stopPropagation(); like(listFor(b.dataset.list)[+b.dataset.like]); return; }
  if ((b = el('[data-playc]'))) { e.stopPropagation(); const c = collection(b.dataset.playc); if (c?.tracks.length) { if (Q.origin?.id === c.id && S.cur) toggle(); else playList(c.tracks, 0, { id: c.id, name: c.name }); } else toast('Nothing to play here yet'); return; }
  if ((b = el('[data-song]'))) {
    const list = listFor(b.dataset.list), want = b.closest('[data-k]')?.dataset.k;
    let i = +b.dataset.song;
    if (want && (!list[i] || keyOf(list[i]) !== want)) i = list.findIndex((x) => keyOf(x) === want);
    let t = list[i];
    if (!t) return;
    if (isBlocked(t)) { if (View.reveal && View.reveal.has(keyOf(t))) t = { ...t, allow: true }; else { toast('This song is blocked'); return; } }
    b.closest('.card, .trow, .top-hit')?.classList.add('opening');
    const origin = b.dataset.list === 'c' && View.c ? { id: View.c.id, name: View.c.name } : { id: b.dataset.list, name: '' };
    if (S.cur && keyOf(S.cur) === keyOf(t) && Q.origin?.id === origin.id) { toggle(); return; }
    // A search result plays on its own; when it ends, YouTube Music's radio for that song (songs like it) carries on.
    if (b.dataset.list === 'found') playList([t], 0, origin, { shuffle: false });
    else if (b.dataset.list === 'mine') playList([t, ...list.filter((_, j) => j !== i)], 0, origin, { shuffle: false });
    else playList(list, i, origin);
    return;
  }
  if ((b = el('[data-open]'))) { const id = b.dataset.open; go('collection', id); return; }
  if ((b = el('[data-go]'))) { go(b.dataset.go); return; }
  if ((b = el('[data-genre]'))) { runSearch(b.dataset.genre + ' songs'); return; }
  if ((b = el('[data-yu]'))) { const x = S.ytmUp[+b.dataset.yu]; if (x) playYtm(x); return; }
  if ((b = el('[data-qx]'))) { e.stopPropagation(); const j = +b.dataset.qx; if (j > Q.index) { Q.list.splice(j, 1); render.panel(); render.bar(); } return; }
  if ((b = el('[data-qi]'))) { Q.index = +b.dataset.qi; start(); return; }
  if ((b = el('[data-tab]'))) { View.panelTab = b.dataset.tab; render.panel(); render.bar(); return; }
  if ((b = el('[data-act]'))) act(b.dataset.act, b);
});
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea')) { if (e.key === 'Enter' && e.target.id === 'q') { clearTimeout(searchTimer); runSearch(e.target.value); } return; }
  if (e.key === 'Enter' && e.target.matches('[role=button]')) { e.target.click(); return; }
  if (e.code === 'Space') { e.preventDefault(); toggle(); }
  else if ((e.metaKey || e.ctrlKey) && e.key === 'f') { e.preventDefault(); go('search'); setTimeout(() => $('#q')?.focus(), 60); }
  else if (e.key === '/' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); go('search'); setTimeout(() => $('#q')?.focus(), 60); }
  else if ((e.metaKey || e.ctrlKey) && e.key === 'ArrowUp') { e.preventDefault(); setVolume(S.volume + 0.1); }
  else if ((e.metaKey || e.ctrlKey) && e.key === 'ArrowDown') { e.preventDefault(); setVolume(S.volume - 0.1); }
  else if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'm' || e.key === 'M')) { if (S.volume > 0) { S.preMute = S.volume; setVolume(0); } else setVolume(S.preMute || 0.8); }
  else if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'l' || e.key === 'L') && S.cur) { like(S.cur); render.panel(); }
  else if (e.key === '?') { go('settings'); setTimeout(() => document.getElementById('keys')?.scrollIntoView({ block: 'center' }), 80); }
  else if ((e.metaKey || e.ctrlKey) && e.key === 'ArrowRight') next();
  else if ((e.metaKey || e.ctrlKey) && e.key === 'ArrowLeft') prev();
  else if (e.key === 'ArrowRight' && S.cur) seek(Math.min(S.duration, posNow() + 10));
  else if (e.key === 'ArrowLeft' && S.cur) seek(Math.max(0, posNow() - 10));
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.pick) {
    if (t.dataset.pick === 'acc') { D.settings.accent = t.value; D.settings.coverAccent = false; }
    else { D.settings.custom = { ...(D.settings.custom || { bg: '#101418', acc: '#8ab4ff' }), [t.dataset.pick === 'cbg' ? 'bg' : 'acc']: t.value }; D.settings.theme = 'custom'; }
    applyTheme(); save(); return;
  }
  if (t.dataset && t.dataset.slide) { D.settings.bg = { ...BG(), [t.dataset.slide]: +t.value }; paintBackdrop(); save(); return; } if (e.target.id === 'q') { View.query = e.target.value; clearTimeout(searchTimer); searchTimer = setTimeout(() => runSearch(e.target.value), 110); } });
let dragging = null;
document.addEventListener('pointerdown', (e) => {
  const s = e.target.closest('#seek, #vol'); if (!s || (s.id === 'seek' && (!S.cur || S.ad))) return;
  dragging = s; s.classList.add('drag'); s.setPointerCapture(e.pointerId); moveDrag(e);
});
document.addEventListener('pointermove', (e) => { if (dragging) moveDrag(e); });
document.addEventListener('pointerup', (e) => {
  if (!dragging) return; const s = dragging, r = ratio(e, s); dragging = null; s.classList.remove('drag');
  if (s.id === 'seek' && S.duration) seek(r * S.duration); else if (s.id === 'vol') setVolume(r);
});
const ratio = (e, s) => { const b = s.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); };
function moveDrag(e) {
  const r = ratio(e, dragging);
  dragging.querySelector('.fill').style.width = r * 100 + '%'; dragging.querySelector('.knob').style.left = r * 100 + '%';
  if (dragging.id === 'seek') $('#pos').textContent = clock(r * S.duration); else { S.volume = r; Native.call('volume', { v: r }); }
}
function act(a, b) {
  switch (a) {
    case 'toggle': toggle(); break;
    case 'next': next(); break;
    case 'prev': prev(); break;
    case 'skip-to': if (Q.index < Q.list.length - 1) { Q.index++; start(); } else next(); break;
    case 'shuffle': Q.shuffle = !Q.shuffle; if (Q.shuffle && Q.list.length > Q.index + 1) Q.list = [...Q.list.slice(0, Q.index + 1), ...shuffleArr(Q.list.slice(Q.index + 1))]; render.bar(); render.panel(); break;
    case 'repeat': Q.repeat = Q.repeat === 'off' ? 'all' : Q.repeat === 'all' ? 'one' : 'off'; render.bar(); break;
    case 'mute': setVolume(S.volume > 0 ? 0 : D.settings.lastVolume || 0.8); if (S.volume) D.settings.lastVolume = S.volume; break;
    case 'like-cur': like(S.cur); render.panel(); break;
    case 'more-cur': { if (S.cur) { const r = b.getBoundingClientRect(); openMenu(menuItems('song', S.cur.title, S.cur.artist), r.left, r.top - 8); } break; }
    case 'lyrics': if (D.settings.panel && View.panelTab === 'np') D.settings.panel = false; else { D.settings.panel = true; View.panelTab = 'np'; } save(); render.panel(); render.bar(); break;
    case 'queue': if (D.settings.panel && View.panelTab === 'queue') D.settings.panel = false; else { D.settings.panel = true; View.panelTab = 'queue'; } save(); render.panel(); render.bar(); break;
    case 'panel': D.settings.panel = false; save(); render.panel(); render.bar(); break;
    case 'back': goBack(); break;
    case 'fwd': goFwd(); break;
    case 'play-c': { const c = View.c; if (!c?.tracks.length) break; if (Q.origin?.id === c.id && S.cur) toggle(); else playList(c.tracks, 0, { id: c.id, name: c.name }, { shuffle: false }); break; }
    case 'shuffle-c': { const c = View.c; if (c?.tracks.length) playList(c.tracks, Math.floor(Math.random() * c.tracks.length), { id: c.id, name: c.name }, { shuffle: true }); break; }
    case 'radio': go('search'); runSearch(b.dataset.q); break;
    case 'new-playlist': { const p = { id: 'tide:' + uid(), name: `My Playlist #${D.playlists.filter((x) => !x.spotifyId).length + 1}`, art: '', tracks: [] }; D.playlists.unshift(p); save(); go('collection', p.id); break; }
    case 'delete-playlist': D.playlists = D.playlists.filter((p) => p.id !== View.id); save(); go('home'); break;
    case 'connect': Spotify.connect(); break;
    case 'connect-basic': case 'taste-spotify-basic': Spotify.connectBasic(); break;
    case 'taste-survey': openSurvey(); break;
    case 'taste-pick': openPick(); break;
    case 'taste-paste': openPaste(); break;
    case 'taste-forma': if (D.forma.plays.length) { toast('Using what you play in Forma'); go('home'); } else { pullForma(); toast('Play something in Forma and it lands here'); } break;
    case 'import-link': { const v = $('#splink')?.value || $('#q')?.value || ''; importLink(v); break; }
    case 'copy': copy(b.dataset.text || ''); break;
    case 'open': Native.call('open', { url: b.dataset.url }).catch(() => {}); break;
    case 'sync': Spotify.sync(true); break;
    case 'disconnect': Spotify.disconnect(); break;
    case 'use-forma-id': { const f = $('#cid'); if (f) f.value = Boot.formaClientId; D.spotify.clientId = Boot.formaClientId; save(); break; }
    case 'account': Native.call('account').catch(() => {}); break;
    case 'fast-ads': D.settings.fastAds = !D.settings.fastAds; Native.call('fastAds', { on: D.settings.fastAds }); save(); render.page(); break;
    case 'forma': D.settings.forma = !D.settings.forma; save(); render.page(); if (D.settings.forma) { link.taste(); link.plays(); link.now(); } else Native.call('link', { kind: 'now', data: { app: 'Tide', title: '', playing: false, at: Date.now() } }); break;
    case 'reveal': { (View.reveal = View.reveal || new Set()).add(b.dataset.k); const sc = $('#page').scrollTop; render.page(); $('#page').scrollTop = sc; break; }
    case 'q-clear': { Q.list.length = Q.index + 1; render.panel(); render.bar(); toast('Queue cleared. YouTube Music’s radio carries on after this song'); break; }
    case 'q-save': {
      const tracks = Q.list.filter((x) => !isBlocked(x)).map((x) => ({ ...x }));
      if (tracks.length) { D.playlists.unshift({ id: 'tide:' + uid(), name: 'Queue · ' + new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), art: '', tracks }); save(); render.side(); toast(`Saved ${tracks.length} songs as a playlist`); }
      break;
    }
    case 'unhide': { if (b.dataset.kind === 'artist') delete D.hide.artists[b.dataset.id]; else delete D.hide.songs[b.dataset.id]; save(); if (View.homeSnap) View.homeSnap.rec = recent(); render.page(); toast('Back to normal'); break; }
    case 'forget-matches': D.resolved = {}; save(); render.page(); toast('Songs will be found again as they play'); break;
    case 'theme': D.settings.theme = b.dataset.id; if (b.dataset.id === 'custom' && !D.settings.custom) D.settings.custom = { bg: '#101418', acc: '#8ab4ff' }; save(); applyTheme(); redrawSettings(); break;
    case 'accent': D.settings.accent = b.dataset.c; D.settings.coverAccent = false; save(); applyTheme(); redrawSettings(); break;
    case 'bg-kind': D.settings.bg = { ...BG(), kind: b.dataset.kind, ...(b.dataset.id ? { grad: b.dataset.id } : {}), ...(b.dataset.kind === 'art' && !(D.settings.bg && D.settings.bg.kind === 'art') ? { blur: 50, dim: 35 } : {}), ...(b.dataset.kind === 'gradient' ? { dim: 10 } : {}) }; save(); paintBackdrop(); redrawSettings(); break;
    case 'bg-file': document.getElementById('bgfile')?.click(); break;
    case 'bg-url': { const u = (document.getElementById('bgurl')?.value || '').trim(); if (!/^https?:\/\//i.test(u)) { toast('Paste a link that starts with https://'); break; } D.settings.bg = { ...BG(), kind: 'image', image: u }; save(); paintBackdrop(); redrawSettings(); break; }
    case 'font': D.settings.font = b.dataset.id; save(); applyTheme(); redrawSettings(); break;
    case 'cover-accent': D.settings.coverAccent = !D.settings.coverAccent; save(); applyTheme(); redrawSettings(); break;
  }
}

// ---------- Start ----------
let Boot = {};
const _bar = render.bar.bind(render);
render.bar = function () { _bar(); if (S.cur?.art) accent(S.cur.art); };
(async function startTide() {
  Boot = await Native.call('boot').catch(() => ({})) || {};
  if (Boot.data) { try { D = { ...fresh(), ...JSON.parse(Boot.data) }; D.settings = { ...fresh().settings, ...D.settings }; D.spotify = { ...fresh().spotify, ...D.spotify, syncing: false }; D.taste = { ...fresh().taste, ...D.taste }; D.hide = { songs: {}, artists: {}, ...D.hide }; } catch { D = fresh(); } }
  try { forgetOldLinks(); } catch (_) {}
  S.volume = D.settings.volume; applyTheme();
  Native.call('volume', { v: S.volume }).catch(() => {});
  Native.call('fastAds', { on: D.settings.fastAds }).catch(() => {});
  if (typeof pushEq === 'function') pushEq(true);
  render.all();
  if (D.settings.forma) { link.taste(); link.plays(); pullForma(); }
  setInterval(() => { if (D.settings.forma) pullForma(); }, 5 * 60_000);
  // Keep syncing: on opening when it's been six hours, and every six hours after.
  const due = () => (D.spotify.refresh || D.spotify.access) && D.spotify.problem !== 'signed-out' && Date.now() - D.spotify.lastSync > 6 * 3600_000;
  if (due()) setTimeout(() => Spotify.sync(false), 1500);
  setInterval(() => { if (due()) Spotify.sync(false); }, 15 * 60_000);
})();

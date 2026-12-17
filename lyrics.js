// Tide's lyrics, found carefully. LRCLIB holds many entries per song (album cut, live take, remix, a different song
// with the same name); Tide gathers them, keeps only ones that are this song by this artist, prefers the one whose
// length matches what is actually playing, and shows timed lines only when the timing can be trusted. A wrong match
// can be corrected by hand (Wrong lyrics?), and the timing nudged; both are remembered for the song.
(() => {
  const fold = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ');
  // A title as a catalogue knows it: no "(Official Video)", "[Lyrics]", "feat. …", "- Remastered 2011".
  const bare = (s) => fold(s).replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/\s+-\s+(\d{4}\s+)?(remaster|single|radio|album|mono|stereo|bonus|deluxe|original)[^-]*$/, ' ')
    .replace(/\b(feat|ft|featuring)\b\.?.*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const KINDS = ['live', 'remix', 'acoustic', 'sped', 'slowed', 'instrumental', 'karaoke', 'demo', 'nightcore', 'reverb', 'cover', 'piano', 'orchestral', 'stripped'];
  const kinds = (s) => { s = fold(s); return KINDS.filter((w) => new RegExp('\\b' + w).test(s)); };
  const names = (artist) => String(artist || '').split(/\s*(?:,|&|\band\b|\bx\b|\bfeat\.?|\bft\.?|\bwith\b|·)\s*/i).map((n) => fold(n).replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(topic|vevo|official)\b/g, '').trim()).filter((n) => n.length > 1);
  // "Artist - Song" (as videos are often named) is the song.
  const songTitle = (t) => { let title = String(t.title || ''); const i = title.indexOf(' - '); if (i > 0) { const left = bare(title.slice(0, i)); if (names(t.artist).some((n) => n === left || left.includes(n))) title = title.slice(i + 3); } return title; };
  const parse = (text) => String(text || '').split('\n').map((l) => { const m = l.match(/^\s*\[(\d+):(\d+(?:\.\d+)?)\](.*)$/); return m ? { t: +m[1] * 60 + +m[2], text: m[3].trim() } : null; }).filter(Boolean);

  /// How well an entry fits the song (higher is better); null when it is some other song.
  function score(rec, t, dur) {
    if (!rec || !(rec.syncedLyrics || rec.plainLyrics || rec.instrumental)) return null;
    const want = bare(songTitle(t)), got = bare(rec.trackName);
    if (!want || !got) return null;
    let n = 0;
    if (want === got) n += 50;
    else if ((got.startsWith(want + ' ') || want.startsWith(got + ' ')) && Math.min(want.length, got.length) >= 4) n += 24;
    else return null;
    // A song in another script gets its words in that script: an entry that is all Latin letters is an English
    // translation or a romanisation, not the lyrics.
    if (/[\u0400-\u04FF\u0590-\u06FF\u0900-\u0DFF\u0E00-\u0EFF\u1100-\u11FF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(t.title + ' ' + t.artist)) {
      const text = rec.plainLyrics || rec.syncedLyrics || '', letters = text.replace(/[^\p{L}]/gu, '');
      if (letters.length > 40) { const lat = (letters.match(/[A-Za-z]/g) || []).length / letters.length; if (lat > 0.9) n -= 70; else n += 15; }
    }
    const mine = names(t.artist), theirs = names(rec.artistName), all = fold(rec.artistName);
    const artistOk = !mine.length || mine.some((a) => theirs.some((b) => a === b || a.includes(b) || b.includes(a)) || all.includes(a));
    n += !mine.length ? 0 : artistOk ? 30 : -45;
    const gap = dur && rec.duration ? Math.abs(dur - rec.duration) : null;
    if (gap !== null) n += gap <= 2 ? 40 : gap <= 4 ? 26 : gap <= 8 ? 6 : gap <= 20 ? -20 : -50;
    // A live take's words and timing aren't the studio song's, and the other way round.
    const a = kinds(t.title), b = kinds(rec.trackName);
    n -= 32 * (a.filter((k) => !b.includes(k)).length + b.filter((k) => !a.includes(k)).length);
    if (rec.syncedLyrics) { n += 12; if (dur && dur > 30) { const m = String(rec.syncedLyrics).match(/\[(\d+):(\d+)(?:\.\d+)?\][^\[]*$/); if (m && +m[1] * 60 + +m[2] > dur + 3) n -= 30; } }
    // Without the right artist, only a length that matches makes it believable.
    if (!artistOk && !(gap !== null && gap <= 2)) return null;
    return n;
  }
  const rank = (list, t, dur) => list.map((rec) => ({ rec, n: score(rec, t, dur) })).filter((x) => x.n !== null && x.n >= 40).sort((x, y) => y.n - x.n);

  const get = async (url) => {
    const res = await Native.call('fetch', { url }).catch(() => null);
    if (!res || res.status !== 200) return [];
    try { const data = JSON.parse(res.body); return (Array.isArray(data) ? data : [data]).filter((r) => r && r.id); } catch { return []; }
  };
  const qs = (o) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  const picks = () => D.lyricPick || (D.lyricPick = {});
  const offsets = () => D.lyricOffset || (D.lyricOffset = {});
  const scales = () => D.lyricScale || (D.lyricScale = {});
  const trim = (o) => { const k = Object.keys(o); if (k.length > 600) for (const x of k.slice(0, k.length - 500)) delete o[x]; };


  // A second library. LRCLIB is thin on Asian music, and many English-titled songs there are covers filed under the
  // wrong artist; NetEase has timed lyrics for most of it, filed under the singer who actually sings this version.
  const CREDIT = /^\s*(作词|作曲|编曲|制作人|词|曲|歌手|演唱|混音|母带|吉他|贝斯|鼓|Lyrics|Composer|Arranger|Producer|Written)\s*[:：]/i;
  async function netease(title, artist, dur, want) {
    try {
      const q = (title + ' ' + artist).trim();
      const hdr = { Referer: 'https://music.163.com/', Cookie: 'appver=2.7.1.198277; os=pc' };
      const r = await Native.call('fetch', { url: 'https://music.163.com/api/search/get/web?csrf_token=&type=1&offset=0&total=true&limit=8&s=' + encodeURIComponent(q), headers: hdr }).catch(() => null);
      if (!r || r.status !== 200) return [];
      const songs = (JSON.parse(r.body).result || {}).songs || [];
      const mine = names(artist);
      const fits = songs.filter((x) => {
        const theirs = (x.artists || []).map((a) => fold(a.name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
        const okArtist = !mine.length || mine.some((a) => theirs.some((b) => a === b || a.includes(b) || b.includes(a)));
        const d = (x.duration || x.dt || 0) / 1000, okDur = !dur || !d || Math.abs(d - dur) <= 8;
        return okArtist && okDur;
      }).slice(0, 3);
      const out = [];
      await Promise.all(fits.map(async (x) => {
        const l = await Native.call('fetch', { url: 'https://music.163.com/api/song/lyric?lv=1&kv=1&tv=-1&id=' + x.id, headers: hdr }).catch(() => null);
        if (!l || l.status !== 200) return;
        let lrc = ''; try { lrc = (JSON.parse(l.body).lrc || {}).lyric || ''; } catch (_) {}
        const lines = parse(lrc).filter((ln) => ln.text && !CREDIT.test(ln.text));
        if (lines.length < 4) return;
        const synced = lines.map((ln) => '[' + String(Math.floor(ln.t / 60)).padStart(2, '0') + ':' + (ln.t % 60).toFixed(2).padStart(5, '0') + ']' + ln.text).join('\n');
        const names2 = [x.name, ...(x.alias || []), ...(x.transNames || [])].filter(Boolean);
        const trackName = names2.find((n) => bare(n) === want) || x.name;
        out.push({ id: 'ne' + x.id, trackName, artistName: (x.artists || []).map((a) => a.name).join(', '), albumName: (x.album || {}).name || '', duration: (x.duration || x.dt || 0) / 1000, syncedLyrics: synced, plainLyrics: lines.map((ln) => ln.text).join('\n'), source: 'NetEase' });
      }));
      return out;
    } catch (_) { return []; }
  }

  Object.assign(lyrics, {
    cands: [], rec: null, track: null, offset: 0, scale: 1, anchor: null, usedDur: 0, timed: true,
    /// The length of what is actually playing (the player's own word), else the catalogue's.
    dur() { return S.cur && this.track && keyOf(S.cur) === this.key && S.duration > 20 && !S.ad ? S.duration : (this.track && this.track.duration) || 0; },
    async load(t) {
      const key = keyOf(t); if (key === this.key) return;
      Object.assign(this, { key, lines: [], plain: '', state: 'loading', active: -1, cands: [], rec: null, track: t, usedDur: 0, offset: +offsets()[key] || 0, scale: +scales()[key] || 1, anchor: null });
      this.draw();
      const title = songTitle(t).replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/\s+/g, ' ').trim() || t.title, artist = lead(t.artist);
      const chosen = picks()[key];
      if (chosen === 'none') { this.state = 'none'; this.draw(); return; }
      const seen = new Map();
      const add = (list) => { for (const r of list) if (!seen.has(r.id)) seen.set(r.id, r); };
      if (chosen) add(await get('https://lrclib.net/api/get/' + encodeURIComponent(chosen)));
      if (this.key !== key) return;
      if (!(chosen && seen.size)) {
        const [a, b] = await Promise.all([
          get('https://lrclib.net/api/search?' + qs({ track_name: title, artist_name: artist })),
          get('https://lrclib.net/api/search?' + qs({ q: title + ' ' + artist })),
        ]);
        if (this.key !== key) return;
        add(a); add(b);
        // A name the catalogue files differently (a video's title, a featured artist): the title alone.
        if (!rank([...seen.values()], t, this.dur()).length) { add(await get('https://lrclib.net/api/search?' + qs({ track_name: title }))); if (this.key !== key) return; }
        // Still nothing believable (or only a weak match): the second library.
        const best = rank([...seen.values()], t, this.dur())[0];
        if (!best || best.n < 95) { add(await netease(title, artist, this.dur(), bare(songTitle(t)))); if (this.key !== key) return; }
      }
      this.cands = [...seen.values()];
      this.choose();
    },
    /// Picks the entry that fits best for the length now known, and shows it.
    choose() {
      const t = this.track, key = this.key, dur = this.dur(); if (!t) return;
      this.usedDur = dur;
      const chosen = picks()[key];
      const rec = (chosen && this.cands.find((r) => String(r.id) === String(chosen))) || (rank(this.cands, t, dur)[0] || {}).rec || null;
      if (rec === this.rec && this.state !== 'loading') { this.retime(); return; }
      this.rec = rec; this.lines = []; this.plain = '';
      if (!rec) this.state = 'none';
      else if (rec.instrumental && !rec.syncedLyrics && !rec.plainLyrics) this.state = 'instrumental';
      else {
        this.lines = parse(rec.syncedLyrics);
        this.plain = rec.plainLyrics || this.lines.map((l) => l.text).join('\n');
        this.state = this.lines.length && this.trusted() ? 'synced' : this.plain ? 'plain' : 'none';
      }
      this.draw();
    },
    /// Timed lines are shown only when the entry is as long as what plays (a video with a long intro, or another cut,
    /// would run ahead or behind); a choice made by hand is always trusted, with the nudge to line it up.
    trusted() { const d = this.dur(), r = this.rec; return !!picks()[this.key] || !d || !r || !r.duration || Math.abs(d - r.duration) <= 7; },
    retime() { if (!this.rec || !this.lines.length) return; const want = this.trusted() ? 'synced' : 'plain'; if (this.state !== want && (this.state === 'synced' || this.state === 'plain')) { this.state = want; this.draw(); } },
    /// Once the player says how long the song really is, the choice is made again with it.
    tick() {
      if (!this.track || this.state === 'loading' || !S.cur || keyOf(S.cur) !== this.key) return;
      const d = this.dur(); if (d && Math.abs(d - this.usedDur) > 1.5) this.choose();
    },
    /// Tap the instant a new line is sung: the line whose start is nearest now is lined up with it (a tap is ~0.25 s late).
    syncNow() {
      if (this.state !== 'synced' || !S.cur || S.ad || !this.lines.length) { toast('Sync works on timed lyrics while a song plays'); return; }
      const R = posNow() - 0.25; let best = -1, gap = 1e9;
      this.lines.forEach((ln, i) => { const d = Math.abs(this.at(ln.t) - R); if (d < gap) { gap = d; best = i; } });
      if (best < 0 || gap > 7) { toast('Tap Sync right when a line begins'); return; }
      const a = this.anchor, T = this.lines[best].t;
      if (a && Math.abs(R - a.R) >= 25 && Math.abs(T - a.T) >= 20) {
        // Second tap, well apart from the first: both the start and the pace are now known.
        const sc = (R - a.R) / (T - a.T);
        if (sc > 0.9 && sc < 1.1) { this.scale = Math.round(sc * 10000) / 10000; this.offset = Math.max(-30, Math.min(30, Math.round((a.R - a.T * this.scale) * 10) / 10)); this.anchor = null; }
        else { this.anchor = { R, T }; this.scale = 1; this.offset = Math.max(-30, Math.min(30, Math.round((R - T) * 10) / 10)); }
      } else {
        this.scale = a && Math.abs(R - a.R) < 25 ? this.scale : this.scale;
        this.offset = Math.max(-30, Math.min(30, Math.round((R - T * (this.scale || 1)) * 10) / 10));
        this.anchor = { R, T };
      }
      if (this.offset) offsets()[this.key] = this.offset; else delete offsets()[this.key];
      if (this.scale && this.scale !== 1) scales()[this.key] = this.scale; else delete scales()[this.key];
      trim(offsets()); trim(scales()); save(); this.follow && this.follow(true); this.draw && 0;
      toast(this.anchor ? `Synced here. Tap again near the end of the song to fix the pace too` : `Synced: start and pace fixed${this.scale !== 1 ? ' (' + (this.scale > 1 ? '+' : '') + ((this.scale - 1) * 100).toFixed(2) + '%)' : ''}`);
    },
    nudge(by) {
      this.offset = Math.max(-15, Math.min(15, Math.round((this.offset + by) * 10) / 10));
      if (this.offset) offsets()[this.key] = this.offset; else delete offsets()[this.key];
      trim(offsets()); save(); this.follow(true);
      toast(this.offset ? `Lyrics ${this.offset > 0 ? 'later' : 'earlier'} by ${Math.abs(this.offset).toFixed(1)} s` : 'Lyrics timing reset');
    },
    use(id) {
      if (id) picks()[this.key] = id; else delete picks()[this.key];
      trim(picks()); save();
      if (id === 'none') { this.rec = null; this.lines = []; this.plain = ''; this.state = 'none'; this.draw(); return; }
      this.state = 'loading'; this.rec = null; this.choose();
    },
    /// Where the song is, for the lyrics: the player's place, moved by this song's nudge.
    pos() { return (posNow() + 0.25 - this.offset) / (this.scale || 1); },
    /// When, in the song, a line really sounds.
    at(t) { return t * (this.scale || 1) + this.offset; },
    text() { return this.state === 'synced' ? this.lines.map((l) => l.text).join('\n') : this.plain; },
    tools() {
      if (S.ad || this.state === 'loading' || !this.track) return '';
      const has = this.state === 'synced' || this.state === 'plain';
      return `<span class="lyr-tools">${this.state === 'synced' ? `<button data-ly="early" title="Lyrics are late: show them earlier">−</button><button data-ly="late" title="Lyrics are early: show them later">+</button><button data-ly="sync" title="Tap the moment a new line is sung and the lyrics line up with it (T)">Sync</button>` : ''}${has ? '<button data-ly="copy" title="Copy the lyrics">Copy</button>' : ''}<button data-ly="fix" title="Choose other lyrics for this song">${has ? 'Wrong lyrics?' : 'Find lyrics'}</button></span>`;
    },
    html() {
      const head = `<b>Lyrics${this.tools()}</b>`;
      if (S.ad) return '<b>Lyrics</b><span class="none">Back after the ad.</span>';
      if (this.state === 'loading') return '<b>Lyrics</b><span class="none">Finding lyrics…</span>';
      if (this.state === 'none') return head + '<span class="none">No lyrics found for this song.</span>';
      if (this.state === 'instrumental') return head + '<span class="none">♪ Instrumental</span>';
      if (this.state === 'plain') return head + (this.lines.length ? '<span class="none" style="margin-bottom:10px">Not timed to this version of the song.</span>' : '') + this.plain.split('\n').map((l) => `<p>${esc(l) || '&nbsp;'}</p>`).join('');
      return head + this.lines.map((l, i) => `<p data-l="${i}" data-t="${l.t}">${esc(l.text) || '♪'}</p>`).join('');
    },
    follow(force = false) {
      if (this.state !== 'synced') return;
      const box = $('#lyr'); if (!box) return;
      const p = this.pos(); let a = -1;
      for (let i = 0; i < this.lines.length; i++) { if (this.lines[i].t <= p) a = i; else break; }
      if (a === this.active && !force) return;
      this.active = a;
      box.querySelectorAll('p[data-l]').forEach((el, i) => { el.classList.toggle('on', i === a); el.classList.toggle('past', i < a); });
      const el = box.querySelector(`p[data-l="${a}"]`);
      if (el) box.scrollTop = el.offsetTop - box.clientHeight * 0.35;
    },
    /// Wrong lyrics? Every entry found for the song, best first, and a search for others.
    fix() {
      const t = this.track; if (!t) return;
      const st = { q: '', busy: false, extra: [] };
      const row = (r, n) => `<button class="ly-row${this.rec && this.rec.id === r.id ? ' on' : ''}" data-a="pick" data-v="${r.id}"><span><b>${esc(r.trackName || '')}</b><small>${esc([r.artistName, r.albumName].filter(Boolean).join(' · '))}</small></span><em>${r.duration ? clock(r.duration) : ''}${r.syncedLyrics ? ' · timed' : r.instrumental ? ' · instrumental' : ' · words only'}${n !== null && n !== undefined ? '' : ''}</em></button>`;
      const draw = () => {
        const dur = this.dur(), ranked = rank(this.cands, t, dur).map((x) => x.rec), rest = this.cands.filter((r) => !ranked.includes(r) && (r.syncedLyrics || r.plainLyrics));
        const list = [...ranked, ...st.extra.filter((r) => !ranked.includes(r)), ...rest.filter((r) => !st.extra.includes(r))].slice(0, 30);
        return `<div class="ts"><h2>Lyrics for “${esc(t.title)}”</h2><p class="muted">${esc(t.artist || '')}${dur ? ' · ' + clock(dur) : ''}. Choose the entry that is this song; Tide remembers it. The length closest to the song’s keeps the best time.</p>
          <label class="search-box" style="height:42px;margin:12px 0">${icon('search')}<input data-in="q" value="${esc(st.q)}" placeholder="Search other words: a title, an artist, a line" autocomplete="off"></label>
          <div class="ly-list">${st.busy ? '<p class="muted">Searching…</p>' : ''}${list.map((r) => row(r)).join('') || (st.busy ? '' : '<p class="muted">Nothing found yet. Try a search above.</p>')}</div>
          <div class="ts-foot"><button class="btn ghost small" data-a="none">This song has no lyrics</button><span></span>${picks()[this.key] ? '<button class="btn ghost small" data-a="auto">Choose automatically</button>' : ''}</div></div>`;
      };
      let turn = 0, timer = 0;
      Modal.open({ className: 'lyfix', state: st, render: draw, ins: {
        q: (v) => { st.q = v; clearTimeout(timer); const mine = ++turn; if (v.trim().length < 3) return; timer = setTimeout(async () => { st.busy = true; Modal.render(); const found = await get('https://lrclib.net/api/search?' + qs({ q: v.trim() })); if (mine !== turn) return; st.busy = false; st.extra = found; for (const r of found) if (!this.cands.some((c) => c.id === r.id)) this.cands.push(r); Modal.render(); const box = $('.modal [data-in="q"]'); if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); } }, 450); },
      }, acts: {
        x: () => Modal.close(),
        pick: (el) => { Modal.close(); this.use(el.dataset.v); toast('Lyrics changed for this song'); },
        none: () => { Modal.close(); this.use('none'); },
        auto: () => { Modal.close(); this.use(''); },
      } });
    },
  });
  setInterval(() => lyrics.tick(), 1000);

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ly]');
    if (b) {
      e.stopPropagation();
      const k = b.dataset.ly;
      if (k === 'sync') lyrics.syncNow(); else if (k === 'early') lyrics.nudge(-0.5); else if (k === 'late') lyrics.nudge(0.5); else if (k === 'fix') lyrics.fix();
      else if (k === 'copy') Native.call('copy', { text: lyrics.text() }).then(() => toast('Lyrics copied'), () => toast('Could not copy'));
      return;
    }
    // A timed line takes the song to it.
    const line = e.target.closest('#lyr p[data-t]');
    if (line && !S.ad && S.cur) seek(Math.max(0, lyrics.at(+line.dataset.t)));
  });
  window.TideLyrics = { score, rank, bare, songTitle };
})();

// T: the lyrics line up with the line being sung right now.
document.addEventListener('keydown', (e) => {
  if (e.key !== 't' || e.metaKey || e.ctrlKey || e.altKey || (e.target.matches && e.target.matches('input, textarea, [contenteditable]'))) return;
  if (lyrics.state === 'synced' && S.cur) { e.preventDefault(); lyrics.syncNow(); }
});

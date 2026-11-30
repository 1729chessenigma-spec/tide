// Tide Wrapped: a story of your listening (minutes, top artist, top song, when you listen) and share cards for any
// song, all drawn on one canvas so what you see is exactly the picture you copy.
(() => {
  const W = 1080, H = 1350, DAY = 864e5;
  const FONT = { serif: "'Instrument Serif', Georgia, serif", sans: "'Geist', system-ui, sans-serif", mono: "'Geist Mono', ui-monospace, monospace" };
  const PAL = [
    { a: '#14213d', b: '#0b1226', fg: '#f4f1e8', hi: '#ffb454' },
    { a: '#0b3d3a', b: '#06201f', fg: '#eaf7f3', hi: '#6ff0cf' },
    { a: '#4a1942', b: '#230a20', fg: '#fbeef8', hi: '#ff8ad8' },
    { a: '#3b2a0e', b: '#1b1305', fg: '#fdf3de', hi: '#ffc857' },
    { a: '#1c2b46', b: '#0a1020', fg: '#eef3ff', hi: '#8ab4ff' },
    { a: '#2d2d2d', b: '#0c0c0c', fg: '#f3f3f0', hi: '#e9e7e1' },
  ];
  const nf = (n) => Math.round(n).toLocaleString();
  const hist = () => (D.history || []).filter((h) => h && h.t && !isBlocked(h.t));

  // ---------- The numbers ----------
  function data() {
    const h = hist(); if (!h.length) return null;
    const songs = new Map(), artists = new Map(), hours = new Array(24).fill(0), days = new Array(7).fill(0), seen = new Set();
    let secs = 0, first = Infinity;
    for (const x of h) {
      const k = keyOf(x.t), c = songs.get(k) || { t: x.t, n: 0 }; c.n++; songs.set(k, c);
      const a = lead(x.t.artist); if (a) { const d = artists.get(low(a)) || { name: a, n: 0, art: '' }; d.n++; if (!d.art && x.t.art) d.art = x.t.art; artists.set(low(a), d); }
      const d = new Date(x.at); hours[d.getHours()]++; days[(d.getDay() + 6) % 7]++; seen.add(d.toDateString()); secs += +x.t.duration || 210; first = Math.min(first, x.at);
    }
    let best = 0, run = 0, prev = null;
    for (const t of [...seen].map((s) => new Date(s).getTime()).sort((a, b) => a - b)) { run = prev !== null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
    const top = (m, n) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, n);
    const peak = hours.indexOf(Math.max(...hours)), dpeak = days.indexOf(Math.max(...days));
    return { plays: h.length, minutes: secs / 60, songs: songs.size, artists: artists.size, topSongs: top(songs, 5), topArtists: top(artists, 5), peak, dpeak, streak: best, daysWith: seen.size, since: new Date(first) };
  }
  const an = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  const hourWord = (h) => (h < 5 ? 'night owl' : h < 12 ? 'morning listener' : h < 17 ? 'afternoon listener' : h < 22 ? 'evening listener' : 'late-night listener');
  const clock12 = (h) => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
  const DAYN = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];

  // ---------- Drawing helpers ----------
  const imgs = new Map();
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (imgs.has(src)) return imgs.get(src);
    const p = new Promise((res) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; setTimeout(() => res(null), 4000); });
    imgs.set(src, p); return p;
  }
  function fit(ctx, text, maxW, size, weight, family, min = 40) { let s = size; do { ctx.font = `${weight} ${s}px ${family}`; if (ctx.measureText(text).width <= maxW) break; s -= 4; } while (s > min); return s; }
  function clip(ctx, text, maxW) { if (ctx.measureText(text).width <= maxW) return text; let t = text; while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t.trimEnd() + '…'; }
  function wrap(ctx, text, maxW, maxLines) {
    const words = String(text).split(/\s+/), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = clip(ctx, lines[maxLines - 1] + '…', maxW); }
    return lines;
  }
  function ground(ctx, p, art) {
    const g = ctx.createLinearGradient(0, 0, W * 0.6, H); g.addColorStop(0, p.a); g.addColorStop(1, p.b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.18; ctx.fillStyle = p.hi; ctx.beginPath(); ctx.arc(W * 0.92, H * 0.08, 380, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = p.fg; ctx.globalAlpha = 0.9; ctx.font = `400 44px ${FONT.serif}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillText('Tide', 80, 118);
    ctx.font = `500 22px ${FONT.mono}`; ctx.globalAlpha = 0.55; ctx.textAlign = 'right'; ctx.fillText(art || 'WRAPPED', W - 80, 114); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }
  const eyebrow = (ctx, p, t, y) => { ctx.fillStyle = p.hi; ctx.font = `500 30px ${FONT.mono}`; ctx.textAlign = 'left'; ctx.fillText(t.toUpperCase(), 80, y); };
  const big = (ctx, p, t, y, size, family = FONT.serif) => { ctx.fillStyle = p.fg; const s = fit(ctx, t, W - 160, size, 400, family, 56); ctx.font = `400 ${s}px ${family}`; ctx.fillText(t, 80, y); return s; };
  const small = (ctx, p, t, y, size = 40, alpha = 0.75) => { ctx.fillStyle = p.fg; ctx.globalAlpha = alpha; ctx.font = `400 ${size}px ${FONT.sans}`; for (const [i, l] of wrap(ctx, t, W - 160, 3).entries()) ctx.fillText(l, 80, y + i * (size * 1.35)); ctx.globalAlpha = 1; };
  function coverBox(ctx, im, x, y, s, p) {
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, s, s, 28); ctx.clip();
    if (im) ctx.drawImage(im, x, y, s, s); else { ctx.fillStyle = p.b; ctx.fillRect(x, y, s, s); ctx.fillStyle = p.hi; ctx.globalAlpha = 0.5; ctx.font = `400 ${s * 0.4}px ${FONT.serif}`; ctx.textAlign = 'center'; ctx.fillText('♪', x + s / 2, y + s * 0.65); ctx.globalAlpha = 1; ctx.textAlign = 'left'; }
    ctx.restore();
  }

  // ---------- The slides ----------
  function slides(d) {
    const year = new Date().getFullYear(), since = d.since.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
    const S1 = d.topSongs[0], A1 = d.topArtists[0];
    return [
      { p: PAL[0], draw: (ctx, p) => { eyebrow(ctx, p, 'Your listening', 420); big(ctx, p, 'Tide', 700, 300); big(ctx, p, 'Wrapped.', 900, 220); small(ctx, p, `Everything you played since ${since}.`, 1040, 42); } },
      { p: PAL[1], draw: (ctx, p) => { eyebrow(ctx, p, 'You listened for', 380); big(ctx, p, nf(d.minutes), 700, 340, FONT.serif); ctx.fillStyle = p.hi; ctx.font = `400 90px ${FONT.serif}`; ctx.fillText(d.minutes >= 120 ? 'minutes' : 'minute' + (Math.round(d.minutes) === 1 ? '' : 's'), 80, 810); small(ctx, p, `${nf(d.plays)} plays · ${nf(d.songs)} different songs · ${nf(d.artists)} artists`, 960, 40); small(ctx, p, d.minutes >= 60 ? `That is about ${(d.minutes / 60).toFixed(d.minutes >= 600 ? 0 : 1)} hours of music.` : '', 1090, 36, 0.55); } },
      { p: PAL[2], art: A1.art, draw: async (ctx, p) => { eyebrow(ctx, p, 'Your top artist', 380); const im = await loadImg(A1.art); if (im) coverBox(ctx, im, 80, 470, 420, p); const x = im ? 80 : 80; const y = im ? 1010 : 640; big(ctx, p, A1.name, y, 150); small(ctx, p, `${nf(A1.n)} plays`, y + 80, 52, 0.85); if (d.topArtists[1]) small(ctx, p, 'Then ' + d.topArtists.slice(1, 4).map((a) => a.name).join(', '), y + 170, 36, 0.6); } },
      { p: PAL[3], draw: async (ctx, p) => { eyebrow(ctx, p, 'Your top song', 380); const im = await loadImg(S1.t.art); coverBox(ctx, im, 80, 450, 520, p); ctx.fillStyle = p.fg; ctx.font = `400 ${fit(ctx, S1.t.title, W - 160, 130, 400, FONT.serif, 64)}px ${FONT.serif}`; const lines = wrap(ctx, S1.t.title, W - 160, 2); lines.forEach((l, i) => ctx.fillText(l, 80, 1090 + i * 120 - (lines.length - 1) * 40)); small(ctx, p, `${S1.t.artist}`, 1160 + (lines.length - 1) * 80, 46, 0.85); small(ctx, p, `${nf(S1.n)} plays`, 1230 + (lines.length - 1) * 80, 36, 0.55); } },
      { p: PAL[4], draw: (ctx, p) => { eyebrow(ctx, p, 'Your top 5 songs', 300); d.topSongs.forEach((c, i) => { const y = 440 + i * 168; ctx.fillStyle = p.hi; ctx.font = `400 84px ${FONT.serif}`; ctx.fillText(String(i + 1), 80, y + 40); ctx.fillStyle = p.fg; ctx.font = `500 46px ${FONT.sans}`; ctx.fillText(clip(ctx, c.t.title, W - 330), 190, y); ctx.globalAlpha = 0.65; ctx.font = `400 34px ${FONT.sans}`; ctx.fillText(clip(ctx, `${c.t.artist} · ${nf(c.n)} plays`, W - 330), 190, y + 52); ctx.globalAlpha = 1; }); } },
      { p: PAL[5], draw: (ctx, p) => { eyebrow(ctx, p, 'When you listen', 330); big(ctx, p, `You are ${an(hourWord(d.peak))}.`, 560, 150); const ln = wrap(ctx, `You are ${an(hourWord(d.peak))}.`, W - 160, 3); small(ctx, p, `Your busiest hour is ${clock12(d.peak)}, and your favorite day is ${DAYN[d.dpeak]}.`, 880, 44); small(ctx, p, `You played music on ${nf(d.daysWith)} different days. Longest streak: ${nf(d.streak)} ${d.streak === 1 ? 'day' : 'days'} in a row.`, 1080, 40, 0.6); void ln; } },
    ];
  }
  // A single song, as a card to share.
  function songCard(t) {
    return [{ p: PAL[(keyOf(t).length) % PAL.length], draw: async (ctx, p) => {
      const im = await loadImg(t.art); coverBox(ctx, im, 130, 250, 820, p);
      ctx.fillStyle = p.fg; ctx.textAlign = 'left'; const s = fit(ctx, t.title, 820, 96, 400, FONT.serif, 52); ctx.font = `400 ${s}px ${FONT.serif}`; ctx.fillText(clip(ctx, t.title, 820), 130, 1150);
      small(ctx, p, t.artist || '', 1215, 46, 0.8); ctx.fillStyle = p.hi; ctx.font = `500 26px ${FONT.mono}`; ctx.fillText('LISTENING ON TIDE', 130, 1292);
    } }];
  }

  // ---------- The viewer ----------
  const V = { el: null, i: 0, list: [], cv: null, busy: 0 };
  async function paint() {
    const s = V.list[V.i]; if (!s) return; const mine = ++V.busy; const c = V.cv, ctx = c.getContext('2d');
    ctx.save(); ground(ctx, s.p, s.art ? 'WRAPPED' : V.single ? 'NOW PLAYING' : 'WRAPPED'); await s.draw(ctx, s.p); ctx.restore();
    if (mine !== V.busy) return;
    V.el.querySelectorAll('.wr-dots i').forEach((d, i) => d.classList.toggle('on', i === V.i));
    V.el.querySelector('[data-w="prev"]').hidden = V.i === 0; V.el.querySelector('[data-w="next"]').hidden = V.i === V.list.length - 1;
  }
  function open(list, single) {
    close(); V.list = list; V.i = 0; V.single = !!single;
    const el = document.createElement('div'); el.id = 'wrapped'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', single ? 'Share card' : 'Tide Wrapped');
    el.innerHTML = `<div class="wr-stage"><canvas width="${W}" height="${H}"></canvas><button class="wr-nav l" data-w="prev" aria-label="Previous">‹</button><button class="wr-nav r" data-w="next" aria-label="Next">›</button></div>
      <div class="wr-bar"><div class="wr-dots">${list.map(() => '<i></i>').join('')}</div><button class="btn" data-w="copy">Copy image</button><button class="btn ghost" data-w="close">Close</button></div>`;
    document.body.appendChild(el); V.el = el; V.cv = el.querySelector('canvas');
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-w]'); const k = b && b.dataset.w;
      if (k === 'close' || e.target === el) close(); else if (k === 'next') go(1); else if (k === 'prev') go(-1); else if (k === 'copy') copyImage();
      else if (e.target === V.cv) { const r = V.cv.getBoundingClientRect(); go(e.clientX - r.left > r.width / 2 ? 1 : -1); }
    });
    document.addEventListener('keydown', onKey, true); paint();
  }
  const go = (d) => { const n = Math.max(0, Math.min(V.list.length - 1, V.i + d)); if (n !== V.i) { V.i = n; paint(); } };
  const onKey = (e) => { if (!V.el) return; if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowRight') { e.stopPropagation(); go(1); } else if (e.key === 'ArrowLeft') { e.stopPropagation(); go(-1); } };
  function close() { if (V.el) { V.el.remove(); V.el = null; document.removeEventListener('keydown', onKey, true); } }
  async function copyImage() {
    let url; try { url = V.cv.toDataURL('image/png'); } catch (_) { return toast('Could not copy this card'); }
    const b64 = url.split(',')[1];
    try { await Native.call('copyimage', { png: b64 }); toast('Copied. Paste it into a message or post'); }
    catch (_) {
      try { const blob = await (await fetch(url)).blob(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Copied. Paste it into a message or post'); }
      catch (e3) { toast('Could not copy the image here'); }
    }
  }
  function openWrapped() { const d = data(); if (!d) return toast('Play some music first, then come back to this'); open(slides(d), false); }
  function shareSong(t) { if (!t) return toast('Nothing to share yet'); open(songCard(t), true); }

  // ---------- Where it lives ----------
  const _stats = PAGES.stats;
  PAGES.stats = () => _stats().replace('</h1>', `</h1><button class="wr-open" data-w="open"><span>Tide Wrapped</span><small>Your listening, as a story you can share</small></button>`);
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.wr-open'); if (b) openWrapped(); });
  const _items = window.moreSongItems;
  window.moreSongItems = (t) => [...(_items ? _items(t) : []), ...(t ? [{ label: 'Share as image', run: () => shareSong(t) }] : [])];
  if (window.TideX && TideX.Pal) { const pal = TideX.Pal, base = pal.commands.bind(pal); pal.commands = () => [{ n: 'Open Tide Wrapped', k: 'Command', f: openWrapped }, { n: 'Share what’s playing as an image', k: 'Command', f: () => shareSong(S.cur) }, ...base()]; }
  window.TideWrapped = { data, open: openWrapped, share: shareSong };
})();

// Tide resume: pressing play after a long pause sometimes does nothing (YouTube Music's page went stale, asked
// "Continue watching?", or lost its stream). This watches what happens after you press play and, if the music doesn't
// actually start, tries again, then reloads the same song at the same spot, then builds a fresh player.
(() => {
  let good = 0, pressedAt = 0, timers = [], seekTimer = 0;
  const heard = () => good > pressedAt;                                  // the player has said "playing" since you pressed play
  Native.on('player', (s) => {
    if (!s) return;
    if (s.ad || s.playing) good = Date.now();                              // an ad counts: nothing to fix there
  });
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const where = () => S.expected || S.curVid || '';
  // After a reload, jump back to where you were once the song is up.
  function seekBack(pos) {
    clearInterval(seekTimer); if (!(pos > 3)) return; const t0 = Date.now();
    seekTimer = setInterval(() => {
      if (Date.now() - t0 > 30000) return clearInterval(seekTimer);
      if (S.live && heard()) { clearInterval(seekTimer); if (posNow() < pos - 2) { Native.call('seek', { t: pos }); S.position = pos; S.stamp = Date.now(); } }
    }, 600);
  }
  const note = (what, extra) => { try { dbg('resume', { what, ...extra }); } catch (_) {} };
  function watch(pos) {
    clear();
    if (String(S.expected || '').startsWith('local:')) return;
    timers.push(setTimeout(() => { if (!S.cur || heard()) return; note('nudge'); Native.call('resume').catch(() => {}); }, 1500));
    timers.push(setTimeout(() => {
      if (!S.cur || heard()) return;
      const id = where(); if (!id) return;
      note('reload', { id, pos: Math.round(pos) }); S.playing = true; render.bar();
      Native.call('play', { videoId: id, reload: true }).catch(() => {}); seekBack(pos);
    }, 4000));
    timers.push(setTimeout(() => {
      if (!S.cur || heard()) return;
      const id = where(); if (!id) return;
      note('fresh player', { id }); toast('Restarting the player…');
      Native.call('restartPlayer').then(() => Native.call('play', { videoId: id })).catch(() => {}); seekBack(pos);
    }, 9500));
    timers.push(setTimeout(() => { if (S.cur && !heard()) { S.playing = false; render.bar(); toast('Couldn’t resume. Press play to try again'); } }, 16000));
  }
  const _toggle = toggle;
  toggle = function () {
    const willPlay = !!S.cur && !S.playing && !S.ad, pos = posNow();
    const r = _toggle();
    if (willPlay) { pressedAt = Date.now(); watch(pos); } else clear();
    return r;
  };
})();

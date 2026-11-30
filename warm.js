// Tide warm-up: while you listen, Tide quietly finds the YouTube Music version of every song in your queue and library that
// it doesn't know yet, a few seconds apart, so pressing play or Next on any of them starts at once.
(() => {
  const gave = new Map();                     // key -> times it found nothing
  let busy = false;
  const pool = () => [...(Q.list || []).slice((Q.index || 0) + 1, (Q.index || 0) + 14), ...(D.liked || []).slice(0, 400), ...(D.history || []).slice(0, 200).map((h) => h.t || h), ...(typeof allKnown === 'function' ? allKnown().slice(0, 400) : [])];
  const todo = () => pool().find((t) => {
    if (!t || !t.title || t.videoId || isBlocked(t)) return false;
    const k = keyOf(t); return !(D.resolved || {})[k] && (gave.get(k) || 0) < 2;
  });
  setInterval(async () => {
    if (busy || document.hidden || !S.playing) return;
    const t = todo(); if (!t) return;
    busy = true;
    try { const id = await videoFor(t, true); if (!id) { const k = keyOf(t); gave.set(k, (gave.get(k) || 0) + 1); } } catch (_) {} finally { busy = false; }
  }, 1200);
})();

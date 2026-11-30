// Tide polish 2: a "pick up where you left off" card on Home, soft entrance when you move between pages, and a
// glow on the play button while music plays.
(() => {
  const esc2 = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hist = () => (D.history || []).filter((h) => h && h.t && !isBlocked(h.t) && !isHidden(h.t));

  // ---------- "Pick up where you left off" on Home ----------
  const home = PAGES.home;
  PAGES.home = function (...a) {
    const html = home.apply(this, a);
    try {
      const h = hist()[0]; if (!h || S.cur) return html;                // while something plays, the bar already says so
      const t = h.t, ago = Date.now() - h.at, when = ago < 36e5 ? 'a little while ago' : ago < 864e5 ? 'earlier today' : ago < 2 * 864e5 ? 'yesterday' : new Date(h.at).toLocaleDateString(undefined, { weekday: 'long' });
      const card = `<div class="pickup" data-pickup role="button" tabindex="0" aria-label="Play ${esc2(t.title)}">
        ${t.art ? `<div class="pickup-bg" style="background-image:url('${esc2(t.art).replace(/'/g, '%27')}')"></div>` : ''}
        <div class="pickup-art">${cover(t.art, { label: t.title })}</div>
        <div class="pickup-text"><small>Pick up where you left off · ${esc2(when)}</small><b>${esc2(t.title)}</b><span>${esc2(t.artist || '')}</span></div>
        <span class="pickup-play">${icon('play')}</span></div>`;
      return html.replace(/(<h1 class="greet"[^>]*>[\s\S]*?<\/h1>)/, `$1${card}`);
    } catch (_) { return html; }
  };
  document.addEventListener('click', (e) => { const r = e.target.closest && e.target.closest('[data-pickup]'); if (!r) return; const h = hist()[0]; if (!h) return; if (D.settings.autoplay === false) { D.settings.autoplay = true; save(); } playList([h.t], 0, { id: 'radio', name: 'Pick up where you left off' }, { shuffle: false }); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-pickup]')) e.target.click(); });

  // ---------- A soft entrance when you move to another page (not on every small redraw) ----------
  const _go = go;
  go = function (...a) {
    const r = _go(...a);
    try { const p = document.getElementById('page'); if (p) { p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); clearTimeout(go._t); go._t = setTimeout(() => p.classList.remove('enter'), 900); } } catch (_) {}
    return r;
  };

  // ---------- Play state as a data attribute, so CSS can glow ----------
  // In a quick start, Home can be drawn before this file loads: draw it once more so it includes everything.
  setTimeout(() => { try { render.page(); } catch (_) {} }, 60);
  setInterval(() => { document.documentElement.dataset.playing = S.playing && !S.ad ? '1' : '0'; }, 400);
})();

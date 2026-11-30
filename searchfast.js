// Tide fast search: results appear as you type (no Enter), repeat searches are instant from a cache, the previous
// results stay on screen while new ones load, and typing is never interrupted by a redraw.
(() => {
  const CACHE = new Map(), FLIGHT = new Map(), TTL = 10 * 60 * 1000;
  const st = document.createElement('style');
  st.textContent = 'html[data-searching] .search-box svg{animation:tideSrch .8s ease-in-out infinite}@keyframes tideSrch{50%{opacity:.35}}';
  document.head.appendChild(st);
  // Redraw the page without losing what is being typed: the box keeps its text, focus and caret.
  function paint() {
    const box = $('#q'), had = box && document.activeElement === box;
    const val = box ? box.value : null, a = box ? box.selectionStart : 0, b = box ? box.selectionEnd : 0;
    render.page();
    const n = $('#q');
    if (n && val !== null && had) { n.value = val; n.focus(); try { n.setSelectionRange(a, b); } catch (_) {} }
  }
  const fetchList = (q) => {
    const k = low(q); if (FLIGHT.has(k)) return FLIGHT.get(k);
    const p = Native.call('search', { q }).catch(() => []).then((r) => { FLIGHT.delete(k); return Array.isArray(r) ? r : []; });
    FLIGHT.set(k, p); return p;
  };
  runSearch = async function (q) {
    View.query = q = String(q || '').trim();
    if (!q || spotifyLink(q)) { View.results = null; View.searching = false; delete document.documentElement.dataset.searching; paint(); return; }
    if (q.length < 2) { View.searching = false; delete document.documentElement.dataset.searching; return; }   // one letter is too vague to search
    const turn = ++searchTurn, k = low(q), hit = CACHE.get(k);
    View.reveal = new Set();
    if (hit && Date.now() - hit.at < TTL) { View.results = hit.list; View.searching = false; delete document.documentElement.dataset.searching; paint(); return; }
    View.searching = true; document.documentElement.dataset.searching = '1';
    if (!View.results) paint();                       // first search: show the spinner; otherwise leave the last results up
    const list = await fetchList(q);
    if (list.length) { CACHE.set(k, { list, at: Date.now() }); if (CACHE.size > 80) CACHE.delete(CACHE.keys().next().value); }
    if (turn !== searchTurn) return;
    View.searching = false; delete document.documentElement.dataset.searching; View.results = list; paint();
  };
  window.__tideSearchCache = CACHE;
})();

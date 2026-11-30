// Hardware themes: the wordmark and page headings become dot-matrix displays.
(() => {
  if (typeof Dot === 'undefined') return;
  const root = document.documentElement, on = () => root.classList.contains('hw');
  const ink = () => getComputedStyle(root).getPropertyValue('--text').trim() || '#fff';
  const acc = () => getComputedStyle(root).getPropertyValue('--acc').trim();
  const made = new WeakMap();
  function wordmark() {
    const b = document.querySelector('.brand'); if (!b || !on()) return;
    let c = b.querySelector('canvas'); if (!c) { c = document.createElement('canvas'); b.appendChild(c); }
    if (!c.__d) { c.__d = new Dot(c, { cols: 24, rows: 7, dot: .36, on: ink(), off: 'transparent' }); }
    c.__d.o.on = ink(); c.__d.set('TIDE'); c.__d.draw();
  }
  function headings() {
    if (!on()) return;
    document.querySelectorAll('#page h1:not(.hw-done), #page .head h1:not(.hw-done)').forEach((h) => {
      const text = h.textContent.trim(); if (!text || h.querySelector('canvas')) return;
      const chars = Math.min(26, text.length), cols = chars * 6, avail = Math.min(820, (document.getElementById('page')?.clientWidth || 820) - 40), pitch = Math.min(11, Math.floor(avail / cols));
      h.classList.add('hw-done'); if (pitch < 3) return;
      const c = document.createElement('canvas'); c.className = 'hw-h1'; c.style.width = cols * pitch + 'px'; c.style.height = 7 * pitch + 'px'; c.setAttribute('aria-hidden', 'true');
      h.setAttribute('aria-label', text); h.title = text; h.style.fontSize = '0'; h.style.lineHeight = '0'; h.appendChild(c);
      const d = new Dot(c, { cols, rows: 7, dot: .36, on: ink(), off: 'color-mix(in srgb, ' + ink() + ' 9%, transparent)', glow: 0 }); d.set(text); made.set(c, d);
    });
  }
  function recolor() { document.querySelectorAll('canvas.hw-h1').forEach((c) => { const d = made.get(c); if (d) { d.o.on = ink(); d.o.off = 'color-mix(in srgb, ' + ink() + ' 9%, transparent)'; d.draw(); } }); const w = document.querySelector('.brand canvas'); if (w && w.__d) { w.__d.o.on = ink(); w.__d.draw(); } }
  const mo = new MutationObserver(() => { clearTimeout(mo.t); mo.t = setTimeout(() => { wordmark(); headings(); }, 30); });
  const start = () => { mo.observe(document.getElementById('app'), { childList: true, subtree: true }); new MutationObserver(() => { document.querySelectorAll('.hw-done').forEach((h) => { if (!on()) { h.classList.remove('hw-done'); h.style.fontSize = ''; h.style.lineHeight = ''; h.querySelectorAll('canvas').forEach((c) => c.remove()); } }); recolor(); wordmark(); headings(); }).observe(root, { attributes: true, attributeFilter: ['class', 'data-hw', 'style'] }); wordmark(); headings(); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : setTimeout(start, 0);
})();

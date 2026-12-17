// Tide: whatever the accent is, text and marks drawn on it stay readable (dark on a light accent, light on a dark one).
(() => {
  const root = document.documentElement; let last = '';
  const parse = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (m) return m[1].split(',').slice(0, 3).map((x) => +x); const h = String(c).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i); if (!h) return null; let s = h[1]; if (s.length === 3) s = s.replace(/./g, '$&$&'); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const run = () => {
    const rgb = parse(root.style.getPropertyValue('--acc')); if (!rgb) return;
    const on = lum(rgb) > 0.42 ? '#111' : '#fff';
    if (on !== last) { last = on; root.style.setProperty('--on-acc', on); root.style.setProperty('--on-acc-inv', on === '#fff' ? '#111' : '#fff'); }
  };
  new MutationObserver(run).observe(root, { attributes: true, attributeFilter: ['style'] }); run();
})();

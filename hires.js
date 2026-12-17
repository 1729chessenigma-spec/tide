// Tide: covers shown large are swapped for the biggest picture their service has. Thumbnails keep a lighter size.
(() => {
  const MIN = 120;                      // css px: smaller covers stay as they are
  const mz = /mzstatic\.com\/.+\/\d+x\d+[a-z-]*\.(jpg|png|webp)$/i, gg = /(googleusercontent|ggpht)\.com\//, yt = /i\.ytimg\.com\/vi\/[^/]+\/(?:default|mqdefault|hqdefault|sddefault|hq720)\.jpg/;
  const candidates = (u) => {
    if (mz.test(u)) return ['100000x100000-999.jpg', '3000x3000bb.jpg', '2000x2000bb.jpg', '1400x1400bb.jpg'].map((s) => u.replace(/\/\d+x\d+[a-z-]*\.(jpg|png|webp)$/i, '/' + s));
    if (gg.test(u)) return ['=s0', '=w4000-h4000-l100-rj', '=w3000-h3000-l100-rj', '=w2000-h2000-l100-rj'].map((s) => u.replace(/=(w\d+-h\d+|s\d+)[^/]*$/, s));
    if (yt.test(u)) return [u.replace(/\/(default|mqdefault|hqdefault|sddefault|hq720)\.jpg/, '/maxresdefault.jpg')];
    return [];
  };
  const bigEnough = (w, h) => w >= 300 && h >= 300;
  const upgrade = (img) => {
    const base = img.getAttribute('src') || ''; if (!base || img.dataset.hiBase === base || img.dataset.hiDone === base) return;
    if (img.clientWidth < MIN) return;
    // Search results stay light (their small covers) until a song is clicked; everything else gets its biggest cover.
    if (typeof View !== 'undefined' && View.page === 'search' && img.closest('.results, .top-hit')) return;
    const list = candidates(base).filter((c) => c !== base); if (!list.length) { img.dataset.hiDone = base; return; }
    img.dataset.hiBase = base;
    const next = (i) => {
      if (i >= list.length) { img.dataset.hiDone = base; return; }
      const p = new Image(); p.decoding = 'async';
      p.onload = () => { if (img.getAttribute('src') !== base) return; if (!bigEnough(p.naturalWidth, p.naturalHeight) && yt.test(base)) { next(i + 1); return; } img.src = list[i]; img.dataset.hiDone = list[i]; };
      p.onerror = () => next(i + 1);
      p.src = list[i];
    };
    next(0);
  };
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) upgrade(e.target); }), { rootMargin: '200px' }) : null;
  const watch = (img) => { if (img.dataset.hiW) return; img.dataset.hiW = '1'; if (io) io.observe(img); else upgrade(img); };
  const scan = (root) => (root.querySelectorAll ? root.querySelectorAll('.cv img') : []).forEach(watch);
  new MutationObserver((ms) => { for (const m of ms) { m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches && n.matches('.cv img')) watch(n); else scan(n); } }); if (m.type === 'attributes' && m.target.matches && m.target.matches('.cv img')) { const i = m.target; if (i.getAttribute('src') !== i.dataset.hiDone && i.getAttribute('src') !== i.dataset.hiBase) { delete i.dataset.hiBase; if (io) { io.unobserve(i); io.observe(i); } else upgrade(i); } } } })
    .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  scan(document);
})();

// Tide's Swift look: the on/off switch in Settings, and a small pop on a heart when it is liked.
(() => {
  const cfg = () => (D.settings.swiftLook = D.settings.swiftLook || { on: true });
  const apply = () => document.documentElement.classList.toggle('swift-off', cfg().on === false);
  apply();
  const base = window.extrasSettings;
  window.extrasSettings = () => (base ? base() : '') + `<section><div><h3>Swift look</h3><p>Black ground, hairline edges, SF Mono for small detail and Swift orange for hearts, the play head and the page you are on. Off: Tide’s earlier monochrome look.</p></div><button class="switch${cfg().on !== false ? ' on' : ''}" data-swiftlook="1" role="switch" aria-checked="${cfg().on !== false}" aria-label="Swift look"></button></section>`;
  document.addEventListener('click', (e) => {
    const sw = e.target.closest('[data-swiftlook]');
    if (sw) { cfg().on = cfg().on === false; save(); apply(); redrawSettings(); return; }
    const b = e.target.closest('[data-act="like-cur"], .lk, [data-f="like"]');
    if (!b) return;
    const sel = b.dataset.like !== undefined ? `.lk[data-like="${b.dataset.like}"][data-list="${b.dataset.list}"]` : b.dataset.act ? '[data-act="like-cur"]' : '[data-f="like"]';
    setTimeout(() => { const n = document.querySelector(sel); if (n && n.classList.contains('on')) { n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); setTimeout(() => n.classList.remove('pop'), 600); } }, 60);
  }, true);
})();

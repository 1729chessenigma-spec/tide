// Phone behaviour: library tab, tap the mini player to open now playing, swipe down to close, keep sizes measured.
(() => {
  const mq = matchMedia('(max-width: 700px)'), root = document.documentElement;
  const app = () => document.getElementById('app');
  const measure = () => { const b = document.getElementById('bar'), s = document.getElementById('side'); if (mq.matches && b && s) root.style.setProperty('--dock', (b.offsetHeight + s.offsetHeight) + 'px'); else root.style.removeProperty('--dock'); };
  const close = () => { const a = app(); a && a.classList.remove('np-open', 'lib-open'); };
  function addTab() {
    const blk = document.querySelector('#side .side-block'); if (!blk || blk.querySelector('.lib-tab')) return;
    const b = document.createElement('button'); b.className = 'nav lib-tab';
    b.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M4 5v14M9 5v14"/><path d="M14 6.5l5.5 12.5"/></svg><span>Library</span>'; blk.appendChild(b);
  }
  document.addEventListener('click', (e) => {
    if (!mq.matches) return;
    const a = app(); if (!a) return;
    const t = e.target;
    if (t.closest('.lib-tab')) { e.stopPropagation(); a.classList.remove('np-open'); a.classList.toggle('lib-open'); return; }
    if (t.closest('#side .nav, #side [data-open], #side [data-act=new-playlist]')) { a.classList.remove('lib-open'); if (t.closest('#side .nav')) a.classList.remove('np-open'); }
    if (t.closest('#panel [data-act=panel]')) { e.stopPropagation(); e.preventDefault(); a.classList.remove('np-open'); return; }
    if (t.closest('#bar .pb-left .words, #bar .pb-left .cv, #bar .resume') && document.querySelector('#bar .pb-left [data-act=like-cur]')) { a.classList.remove('lib-open'); a.classList.add('np-open'); }
    if (a.classList.contains('np-open') && t.closest('#panel [data-open], #panel [data-go]')) a.classList.remove('np-open');
  }, true);
  let y0 = null;
  document.addEventListener('touchstart', (e) => { y0 = e.target.closest && e.target.closest('#panel .np-top') ? e.touches[0].clientY : null; }, { passive: true });
  document.addEventListener('touchend', (e) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 70) close(); y0 = null; }, { passive: true });
  const start = () => {
    new MutationObserver(() => { addTab(); measure(); }).observe(document.getElementById('app'), { childList: true, subtree: true });
    addEventListener('resize', measure); mq.addEventListener && mq.addEventListener('change', () => { close(); measure(); }); addTab(); measure();
    setTimeout(measure, 400);
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : setTimeout(start, 0);
})();

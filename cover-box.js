// Keep the live iframe attached to the body while Tide redraws its artwork.
(() => {
  const box = document.getElementById('ytbox');
  const app = document.getElementById('app');
  if (!box || !app) return;

  Object.assign(box.style, {
    width: '2px', height: '2px', right: 'auto', bottom: 'auto',
    borderRadius: '0', boxShadow: 'none', transform: 'none',
    transition: 'none', pointerEvents: 'none'
  });

  let frame = 0;
  const resize = new ResizeObserver(schedule);
  let previous = [];

  function place() {
    frame = 0;
    const covers = [...document.querySelectorAll('#panel .np-scroll > .cv.big, #bar .pb-left .cv')];
    if (covers.length !== previous.length || covers.some((el, i) => el !== previous[i])) {
      resize.disconnect();
      covers.forEach(el => resize.observe(el));
      previous = covers;
    }

    for (const cover of covers) {
      const r = cover.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const clip = cover.closest('.np-scroll')?.getBoundingClientRect();
      if (!r.width || !r.height || x < 1 || x > innerWidth - 1 ||
          r.bottom <= 0 || r.bottom + 2 > innerHeight ||
          (clip && (r.bottom <= clip.top || r.bottom + 2 > clip.bottom))) continue;
      // A collapsed or covered panel can retain full layout dimensions.
      if (!cover.contains(document.elementFromPoint(x, r.bottom - 2))) continue;
      box.style.left = (x - 1) + 'px';
      box.style.top = r.bottom + 'px';
      box.style.visibility = 'visible';
      return;
    }
    box.style.visibility = 'hidden';
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(place);
  }
  new MutationObserver(schedule).observe(app, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden']
  });
  document.addEventListener('scroll', schedule, true);
  ['transitionend', 'animationend'].forEach(event => app.addEventListener(event, schedule));
  window.addEventListener('resize', schedule);
  place();
})();

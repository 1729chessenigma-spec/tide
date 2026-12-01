// Website only: wording and settings that describe the Mac app, not the website.
//  - "Send ads straight to their end" does nothing on the website (YouTube's own player plays its ads), so the switch is removed.
//  - "out of sight" / "no ads in the way" were untrue here: YouTube's player is on screen and its ads play as normal.
(() => {
  const SAY = {
    account: 'Tide plays songs through YouTube’s own player. Any ads YouTube attaches to a song play as usual; YouTube Premium, signed in on this browser, avoids them.',
    welcome: 'Four quick ways, no account needed. Songs play through YouTube’s player.',
  };
  function fix() {
    document.querySelectorAll('.set section').forEach((s) => {
      const h = (s.querySelector('h3') || {}).textContent || '';
      if (/^Send ads straight to their end/i.test(h.trim())) { s.remove(); return; }
      if (/^YouTube Music account/i.test(h.trim())) { const p = s.querySelector('p'); if (p && p.textContent !== SAY.account) p.textContent = SAY.account; }
    });
    document.querySelectorAll('.welcome p').forEach((p) => { if (/no ads in the way/i.test(p.textContent)) p.textContent = SAY.welcome; });
  }
  const page = document.getElementById('page');
  if (page) { let raf = 0; new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fix); }).observe(page, { childList: true, subtree: true }); }
  fix();
})();

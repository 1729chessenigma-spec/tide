// Tide safe: wraps the drawing code so that if one part fails (a shelf, a settings block, a menu), the rest still
// appears, and the failure is logged instead of leaving a blank page.
(() => {
  const note = (name, e) => { try { window.__tideGuard.note('draw:' + name, e && (e.stack || e.message || e), name); } catch (_) {} };
  const keepFn = (obj, key, fallback) => { const f = obj[key]; if (typeof f !== 'function') return; obj[key] = function (...a) { try { return f.apply(this, a); } catch (e) { note(key, e); return typeof fallback === 'function' ? fallback() : fallback; } }; };
  // Pieces that return markup or menu items: a failure leaves just that piece out.
  for (const k of ['moreShelves', 'soundSettings', 'plusSettings']) { if (typeof window[k] === 'function') keepFn(window, k, ''); }
  keepFn(window, 'moreSongItems', () => []);
  // Whole regions: a failure shows a quiet message with a retry, never a blank area.
  for (const k of ['side', 'panel', 'bar']) keepFn(render, k, undefined);
  const page = render.page.bind(render);
  render.page = function (...a) {
    try { return page(...a); } catch (e) {
      note('page', e);
      const el = document.getElementById('page'); if (el) el.innerHTML = '<div class="page"><div class="oops"><h2>This page hit a snag</h2><p>Nothing is lost. Tide wrote the details to its log.</p><button class="btn" data-oops="retry">Try again</button> <button class="btn ghost" data-oops="home">Go home</button></div></div>';
    }
  };
  const all = render.all.bind(render);
  render.all = function (...a) { try { return all(...a); } catch (e) { note('all', e); try { render.side(); render.page(); render.panel(); render.bar(); } catch (_) {} } };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-oops]'); if (!b) return; if (b.dataset.oops === 'home') go('home'); else render.page(); });
})();

// Tide guard: every script error is written to the log (tide.log) so a problem is never invisible, and one failing
// part of Tide can't take the rest down with it. Loads first (after the native link) and again at the end (see safe.js).
(() => {
  const buf = []; let timer = 0, noticed = false;
  const flush = () => { const lines = buf.splice(0); if (lines.length && window.Native) Native.call('log', { lines }).catch(() => {}); };
  const note = (kind, msg, where) => {
    const line = new Date().toISOString().slice(11, 23) + ' error ' + JSON.stringify({ kind, msg: String(msg || '').slice(0, 300), where: String(where || '').slice(0, 160) });
    if (buf.length < 40) buf.push(line);
    clearTimeout(timer); timer = setTimeout(flush, 300);
    if (!noticed) { noticed = true; setTimeout(() => { try { const t = document.getElementById('toast'); if (t && typeof toast === 'function') toast('Part of Tide hit a snag. Details are in the log'); } catch (_) {} }, 1500); }
  };
  window.addEventListener('error', (e) => note('error', e.message, (e.filename || '').split('/').pop() + ':' + e.lineno));
  window.addEventListener('unhandledrejection', (e) => note('promise', e.reason && (e.reason.message || e.reason), ''));
  window.__tideGuard = { note };
})();

// Tide's link to the app around it (the Mac app or the Windows app). Both answer the same calls and send the same
// events; in a plain browser (a preview) a stand-in from dev.js answers instead, with sample music.
(() => {
  const listeners = new Map();
  const emit = (type, data) => (listeners.get(type) || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });
  let api;
  if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.tide) {
    let next = 0; const waiting = new Map();
    window.__tideReply = (id, ok, value) => { const w = waiting.get(id); if (!w) return; waiting.delete(id); ok ? w.resolve(value) : w.reject(new Error(value || 'failed')); };
    window.__tideEvent = (type, data) => emit(type, data);
    api = { platform: 'mac', call(cmd, args = {}) { const id = ++next; return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); window.webkit.messageHandlers.tide.postMessage({ id, cmd, args }); }); } };
  } else if (window.tideShell) {
    window.tideShell.onEvent((type, data) => emit(type, data));
    api = { platform: 'windows', call: (cmd, args = {}) => window.tideShell.call(cmd, args) };
  } else {
    api = window.TideDev.native(emit);
  }
  api.on = (type, fn) => { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); };
  window.Native = api;
  document.documentElement.dataset.platform = api.platform;
})();

// Tide translated titles: a song named in another script shows as  the original with its English title in smaller type underneath, everywhere it appears, so you can
// tell what it is and search for it. Translations are remembered (so they work offline later) and only non-Latin scripts
// are asked about; titles already in English are left alone.
(() => {
  const FOREIGN = /[\u0400-\u04FF\u0590-\u06FF\u0900-\u0DFF\u0E00-\u0EFF\u1100-\u11FF\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/;
  const TRAN = () => D.titleTr || (D.titleTr = {});
  const pending = new Map();
  let active = 0, scheduled = false, dirty = false;
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const trim = () => { const o = TRAN(), k = Object.keys(o); if (k.length > 700) for (const x of k.slice(0, k.length - 500)) delete o[x]; };

  const trackFor = (title) => {
    const k = clean(title);
    const srcs = [() => (S && S.cur ? [S.cur] : []), () => (Q && Q.list) || [], () => (View && View.results) || [], () => (D.history || []).map((h) => h.t), () => allKnown()];
    for (const src of srcs) { try { for (const t of src()) if (t && clean(t.title) === k) return t; } catch (_) {} }
    return null;
  };
  const latin = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  async function official(t) {
    if (!t) return '';
    try {
      const term = clean(t.title + ' ' + lead(t.artist));
      const r = await Native.call('fetch', { url: 'https://itunes.apple.com/search?media=music&entity=song&limit=8&country=us&term=' + encodeURIComponent(term) }).catch(() => null);
      if (!r || r.status !== 200) return '';
      const hits = (JSON.parse(r.body).results || []).filter((x) => x.trackName && !FOREIGN.test(x.trackName));
      const dur = t.duration || 0, who = latin(lead(t.artist));
      for (const x of hits) {
        const d = (x.trackTimeMillis || 0) / 1000, durOk = dur && d && Math.abs(d - dur) <= 3, artOk = who.length > 2 && latin(x.artistName).includes(who.slice(0, 6));
        if (durOk && (artOk || !who)) return clean(x.trackName);
        if (artOk && !dur) return clean(x.trackName);
      }
    } catch (_) {}
    return '';
  }
  function ask(title) {
    const key = clean(title); if (!key) return Promise.resolve('');
    const have = TRAN()[key]; if (have !== undefined) return Promise.resolve(have);
    if (pending.has(key)) return pending.get(key);
    const p = (async () => {
      // The catalogue's own English title beats a machine's guess ("Yoru ni Kakeru (Racing Into the Night)").
      const off = await official(trackFor(key)); if (off) { TRAN()[key] = off; trim(); dirty = true; return off; }
      const sl = /[\u3040-\u30FF]/.test(key) ? 'ja' : /[\u1100-\u11FF\uAC00-\uD7AF]/.test(key) ? 'ko' : 'auto';
      const r = await Native.call('fetch', { url: 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + sl + '&tl=en&dt=t&q=' + encodeURIComponent(key) }).catch(() => null);
      if (!r || r.status !== 200) return null;                      // offline or refused: try again another time
      try {
        const j = JSON.parse(r.body), lang = j[2] || '';
        const text = clean((j[0] || []).map((s) => (s && s[0]) || '').join(' '));
        const out = !text || lang === 'en' || text.toLowerCase() === key.toLowerCase() ? '' : text;
        TRAN()[key] = out; trim(); dirty = true; return out;
      } catch (_) { return null; }
    })().finally(() => { pending.delete(key); });
    pending.set(key, p); return p;
  }
  window.__tideTitleTr = (t) => FOREIGN.test(t || '') ? ask(t) : Promise.resolve('');
  window.__tideTitleTrCached = (t) => (TRAN()[clean(t)] || '');

  const SEL = '#page b, #page h3, #bar b, #panel b, #panel h3, .np-title h3, aside b';
  function pass() {
    scheduled = false;
    let asked = 0;
    for (const el of document.querySelectorAll(SEL)) {
      if (el.children.length || el.dataset.trd) continue;
      const text = clean(el.textContent);
      if (text.length < 1 || text.length > 140 || !FOREIGN.test(text)) continue;
      const tr = TRAN()[text];
      if (tr) {
        el.dataset.trd = '1';
        const s = document.createElement('span'); s.className = 'trl'; s.textContent = tr; el.appendChild(s);
      } else if (tr === undefined && asked < 10 && active < 4) {
        asked++; active++;
        ask(text).then((v) => { active--; if (v) kick(); if (dirty) { dirty = false; try { save(); } catch (_) {} } }, () => { active--; });
      }
    }
  }
  function kick() { if (scheduled) return; scheduled = true; requestAnimationFrame(pass); }
  const st = document.createElement('style');
  st.textContent = '.trl{display:block;opacity:.6;font-weight:500;font-size:.78em;line-height:1.25;margin-top:1px;white-space:normal}';
  document.head.appendChild(st);
  new MutationObserver(kick).observe(document.body, { childList: true, subtree: true });
  kick();
})();
